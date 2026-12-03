
// import toaster, { Logger } from '/lib/bobber/control/toaster/index.js';


import bobber from '/lib/bobber/bobber.js';

import { Page } from '/lib/bobber/control/page/index.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];



class MasterToaster {

	#defaults =
	{
		type: 'warning',
		position: 'top-right',  // top-left, top-right, top-center, bottom-left, bottom-right, bottom-center
		duration: 3000,
		//target: document.body // Теперь должен автоматически определять в Page.layers
	};

	queue = new ToastsQueue( this );

	send( message, options = {} ){

		if( this.queue.isQueueing ){

			this.queue.add( message, options ); return;

		}

		let config = { ...this.#defaults, ...options };

		let targetNode = this.#getTarget( config );

		let wrapperClass = `${config.position}`;

		let wrapper = targetNode.querySelector(`.toast-wrapper.${wrapperClass}`);

		if( !wrapper ){

			wrapper = document.createElement( 'div' );

			wrapper.className = `toast-wrapper ${wrapperClass}`;

			let context = {
				isPaused: false,
				toastsTimeline: [] // Храним массив слабых ссылок [ weakToastNodeRef, ...]
			};

			bobber.nodeContexter.set( wrapper, context );

			wrapper.addEventListener( 'pointerenter', () => {

				let context = bobber.nodeContexter.get( wrapper );

				if ( !context ) return;

				context.isPaused = true;

				// Замораживаем таймеры всех живых тостов

				context.toastsTimeline = context.toastsTimeline.filter( weakToastNodeRef => {

					let toastNode = weakToastNodeRef.deref();

					// Чистим массив на лету от мусора и удаленных нод
					if( !toastNode || !toastNode.isConnected ) return false;

					let toastProp = bobber.nodeContexter.get( toastNode );

					if( toastProp ){

						clearTimeout( toastProp.timeoutId );

						toastProp.timeLeft -= ( Date.now() - toastProp.startTime );

					}

					return true;

				});

			});

			wrapper.addEventListener( 'pointerleave', () => {

				let context = bobber.nodeContexter.get( wrapper );

				if ( !context ) return;

				context.isPaused = false;

				// Перезапускаем таймеры для живых тостов
				context.toastsTimeline = context.toastsTimeline.filter( weakToastNodeRef => {

					let toastNode = weakToastNodeRef.deref();

					if( !toastNode || !toastNode.isConnected ) return false;

					if( toastNode.classList.contains( 'toast-leaving' ) ) return true;

					let toastProp = bobber.nodeContexter.get( toastNode );

					if ( toastProp ) {

						toastProp.startTime = Date.now();

						toastProp.timeoutId = setTimeout( () => {

							this.#removeToast( toastNode );

						}, Math.max( toastProp.timeLeft, 500 ) );

					}

					return true;

				});

			});

			targetNode.append( wrapper );

		}


		let toast = document.createElement( 'div' );

		toast.className = `toast-item toast-${config.type}`;


		let content = document.createElement( 'div' );

		content.className = 'toast-content';

		content.textContent = message;

		toast.append( content );


		toast.addEventListener( 'click', () => this.#removeToast( toast ) ); // Досрочный вынос по клику

		wrapper.insertAdjacentElement( config.position.startsWith( 'bottom' ) ? 'afterbegin' : 'beforeend', toast );

		let context = bobber.nodeContexter.get( wrapper );

		let toastProp = {
			timeoutId: null,
			startTime: Date.now(),
			timeLeft: config.duration
		};

		bobber.nodeContexter.set( toast, toastProp );

		if( context ){

			context.toastsTimeline.push( new WeakRef( toast ) );

		}

		requestAnimationFrame( () => {
			toast.style.setProperty( '--toast-height', `${toast.scrollHeight}px` );
			toast.classList.add( 'toast-visible' );
		});

		// Если панель сейчас не на паузе — взводим таймер самоуничтожения
		if( context && !context.isPaused ){
			toastProp.timeoutId = setTimeout( () => {
				this.#removeToast( toast );
			}, config.duration );
		}

	}

	sendLogger( payload, options = {} ) {

		if( !payload ) return;

		let items = payload?.flush?.() ?? payload ?? []; // Logger || Array

		items.forEach( ( item, index ) => {

			setTimeout( () => {

				this.send( item.text, { ...options, type: item.type } );

			}, index * 150 ); 

		});

	}

	#getTarget( config )
	{

		if( 'target' in config && config.target ){

			return typeof config.target === 'string'
				? document.querySelector( config.target)
				: config.target

		}

		return Page.layers.active;

	}

	#removeToast( toast )
	{

		if( !toast.isConnected || toast.classList.contains( 'toast-leaving' ) ) return;

		let wrapper = toast.parentElement;


		let toastProp = bobber.nodeContexter.get( toast );

		if( toastProp ) clearTimeout( toastProp.timeoutId );

		bobber.nodeContexter.delete( toast );


		toast.classList.remove( 'toast-visible' );
		toast.classList.add( 'toast-leaving' );

		toast.addEventListener( 'transitionend', e => {

			if( e.propertyName === 'max-height' || e.propertyName === 'opacity' ){

				toast.remove();

				if( wrapper && !wrapper.children.length ){

					wrapper.remove();

					bobber.nodeContexter.delete( wrapper );

				}

			}

		});

	}

	setOptions( opts ){
		
		this.#defaults = { ...this.#defaults, ...opts }
		
	}

	warning(msg, opts) { this.send( msg, { ...opts, type: 'warning' }); }
	danger(msg, opts)  { this.send( msg, { ...opts, type: 'danger' }); }
	success(msg, opts) { this.send( msg, { ...opts, type: 'success' }); }
	info(msg, opts)    { this.send( msg, { ...opts, type: 'info' }); }

}

class ToastsQueue {

	hub = null;

	#queue = [];

	#isQueueing = false;

	constructor( hub ){

		this.hub = hub;

	}

	get isQueueing(){

		return this.#isQueueing;

	}

	add( message, options ){

		this.#queue.push( { message, options } );

	}

	start(){

		this.#isQueueing = true;

	}

	flush( options = {} ) {

		this.#isQueueing = false;

		let queuedItems = [ ...this.#queue ];

		this.#queue = [];

		queuedItems.forEach( ( item, index ) => {

			setTimeout( () => {

				this.hub.send( item.message, { ...item.options, ...options } );

			}, index * 150 ); 

		});

	}

}

export class Logger {

	#logs = [];

	log( type = 'info', text ){

		this.#logs.push( { type, text } );

	}

	warning(text) { this.log( 'warning', text ); }
	danger(text)  { this.log( 'danger', text ); }
	success(text) { this.log( 'success', text ); }
	info(text)    { this.log( 'info', text ); }

	/**
	 * Очищает логгер и возвращает всё, что накопили
	 */
	flush(){

		let data = [ ...this.#logs ];

		this.#logs = [];

		return data;

	}

	/**
	 * Для воркеров: превращает накопленное в чистый массив при вызове JSON.stringify или ручном апдейте
	 */
	toJSON(){

		return this.#logs;

	}

}


/*  Варианты использования в коде


	import toaster from '#shared/toaster.js';
	

	// 1. Дефолтный вызов (будет желтым warning, упадет в body, позиция top-center)
	toaster.send('Не заполнено наименование!');


	// 2. Полный кастом через метод pop
	toaster.send('Критическая ошибка базы!', {
	  type: 'danger',
	  position: 'bottom-right',
	  duration: 5000,
	  target: '#my-modal-window' // закинет внутрь модалки
	});


	// 3. Вызов через быстрый алиас с кастомным нодом (передаем чистый DOM-элемент)
	const sidePanel = document.getElementById('left-panel');
	toaster.success('Настройки панели применились', { 
	  target: sidePanel, 
	  position: 'top-left' 
	});

	
	// 4. Использование очереди, для тех случаев когда не удаётся выполнить всё на одном лайауте и нужно вывести тосты например в конце в итоговом диалоге
	toaster.queue.start();

	toaster.send( '...' );
	toaster.send( '...' );
	toaster.send( '...' );

	toaster.queue.flush();
	
	
	// 5. Логер постепенно накапливает в себе сообщения, возвращается в составе результата сложных операций // outcome
	logger: new Logger();
	
	logger.warning( "..." );
	logger.success( "..." );
	logger.danger( "..." );
	logger.info( "..." );
	
	toaster.sendLogger( logger );
	
	
	// 6. Переносы строк в сообщении: \n, табуляция спецсимволом: \u2003
	toaster.info( `Синхронизация данных завершена\n\n${finalMessage}` );
	


*/


export default new MasterToaster();

