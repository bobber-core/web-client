
// import { Tooltip } from '/lib/bobber/control/tooltip/index.js';


import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { Page } from '/lib/bobber/control/page/index.js';

import cryptoHelper from '/lib/bobber/utils/cryptoHelper.js';

import { sanitizerHtml } from '/lib/bobber/utils/sanitizerHtml.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'Tooltip';

class Tooltip extends BaseControl {

	container = null;

	nodes = {
		backdrop: null,
		overlay: null,
		arrow: null,
		main: null
	};

	eventControl = null;

	flipObserver = null;

	anchorName = `--tooltip-anchor-${cryptoHelper.randomUUID()}`;


	constructor( prop, events, anchorNode ){

		super( prop, {}, null );

		this.anchorNode = anchorNode;

		if( prop.placement ){ // -> Размещение: объединенное свойство для side и align, в формате 'side-align'

			let [ side, align ] = prop.placement.split( '-' );

			prop.side = side;

			prop.align = align;

		}

		prop.side ??= 'bottom'; // -> Сторона: top, bottom, left, right, middle
		prop.align ??= 'center'; // -> Выравнивание по стороне: start, center, end


		prop.backdropLocked ??= false; // Блокировать закрытие по клику на backdrop


		events ??= {};

		events.open     ??= undefined;
		events.confirm  ??= undefined;
		events.close    ??= undefined;

		this.events = events;

		this.#create();

	}


	buildContainerNode(){

		let { prop, nodes, anchorName } = this;


		let container = this.container = document.createElement( 'div' );

		this.eventControl = bobber.abortController.registerNode( container );

		container.dataset.type = 'bobber.tooltip';
		container.setAttribute( 'id', prop.id );
		container.setAttribute( 'popover', 'manual' );
		container.style.positionAnchor = anchorName;


		{ // Отслеживание изменение позиции при скроле

			let flipObserver = this.flipObserver = new IntersectionObserver( entries => {

				entries.forEach( () => {

					requestAnimationFrame( () => this.#resolvePlacement() );

				});

			}, {

				// Указываем родителем сам документ или область видимости, 
				// но реагируем на ЛЮБЫЕ изменения геометрии (малейший сдвиг на 1 пиксель)
				root: null, 
				threshold: [0, 0.1, 0.9, 1] 

			});

			flipObserver.observe( container ); // Запускаем отслеживание в момент создания

		}


		// Создаем хвостик-стрелочку
		let arrow = nodes.arrow = document.createElement( 'div' );
		arrow.className = 'arrow';
		arrow.style.positionAnchor = anchorName;
		container.append( arrow );


		let main = this.buildMainNode();

		container.append( main );
		
		
		return container;

	}

	buildOverlayNode(){

		let { prop, nodes, anchorName } = this;

		let overlay = nodes.overlay = document.createElement( 'div' );
		overlay.dataset.area = 'tooltip-overlay';
		overlay.className = `${prop.side} ${prop.align}`;

		let targetArea = document.createElement( 'div' );
		targetArea.style.anchorName = anchorName;

		overlay.append( targetArea );

		return overlay;

	}

	buildBackdropNode(){

		let backdrop = this.nodes.backdrop = document.createElement( 'div' );

		backdrop.dataset.area = 'tooltip-backdrop';

		backdrop.setAttribute( 'popover', 'manual' );

		if( this.prop.backdropLocked ){

			backdrop.dataset.locked = '';

		}

		return backdrop;

	}

	buildMainNode(){

		let main = this.nodes.main = document.createElement( 'main' );

		return main;

	}


	#create()
	{

		let { prop, anchorNode, anchorName } = this;


		let container = this.buildContainerNode();

		let overlay = this.buildOverlayNode();

		let backdrop = this.buildBackdropNode();


		anchorNode.append( backdrop );

		anchorNode.append( overlay );

		anchorNode.append( container );


		this.#subscribeEvents();

		bobber.nodeContexter.set( container, this );

	}

	#subscribeEvents()
	{

		let { container, eventControl: { signal }, nodes: { backdrop } } = this;


		container.addEventListener( 'toggle', e => {

			if( e.newState === 'open' ){

				this.#resolvePlacement();

				container.classList.add( 'open' );

			} else 

			if( e.newState === 'closed' ){

				this.destroy();

			}

		}, { signal } );


		container.addEventListener( 'pointerdown', e => {

			e.stopPropagation();

		}, { signal } );

		container.addEventListener( 'click', e => {

			e.stopPropagation();

			let button = e.target.closest( 'button' );

			let context = bobber.nodeContexter.get( button );

			if( context?.closestControl?.( this ) ){

				if( context?.prop?.isTooltipConfirm ){

					let action = context.prop.name ?? context.prop.role;

					this.confirm( action, context, e );

				} else 

				if( context?.prop?.isTooltipCancel ){

					this.close( 'cancelButton' );

				}

			}

		}, { signal } );



		backdrop.addEventListener( 'pointerdown', e => {

			e.stopPropagation();

		}, { signal } );

		backdrop.addEventListener( 'click', e => {

			e.stopPropagation();

		}, { signal } );


		document.addEventListener( 'keydown', e => {

			if( e.key === 'Escape' ){ //Esc

				let inputTags = [ 'INPUT', 'TEXTAREA', 'SELECT' ];

				if ( !inputTags.includes( e.target.tagName ) ) {

					e.stopPropagation();

					this.close( 'pressEscape' );

				}

			}

		}, { signal });

		document.addEventListener( 'pointerdown', e => {

			this.close( 'backdrop' );

		}, { signal });

	}

	#resolvePlacement()
	{

		let { container, nodes, prop } = this;

		let { overlay, arrow } = nodes;

		if ( !container || !overlay || !arrow ) return;

		let rect = {
			tooltip: container.getBoundingClientRect(),
			overlay: overlay.getBoundingClientRect()
		};

		if( rect.tooltip.width === 0 || rect.tooltip.height === 0 ) return;

		let { side, align } = prop;
		let { clientHeight, clientWidth } = document.documentElement;

		let offset = ( arrow.offsetWidth || 12 ) + 4;

		let space = {
			top: rect.overlay.top,
			bottom: clientHeight - rect.overlay.bottom,
			left: rect.overlay.left,
			right: clientWidth - rect.overlay.right
		};

		let fits = {
			top: rect.tooltip.height + offset <= space.top,
			bottom: rect.tooltip.height + offset <= space.bottom,
			left: rect.tooltip.width + offset <= space.left,
			right: rect.tooltip.width + offset <= space.right
		};

		// =========================================================
		// ЭТАП 1: Центральная ось ( middle start / middle end )
		// =========================================================
		if( side === 'middle' ){

			let halfHeight = rect.overlay.height / 2;
			let neededHeight = rect.tooltip.height + offset;

			// В middle якорь стоит ровно в центре оверлея
			let spaceTopFromCenter = space.top + halfHeight;
			let spaceBottomFromCenter = space.bottom + halfHeight;

			if( align === 'start' ){
				// Открывается вверх: если не влезает, а снизу места больше — кидаем в end
				if ( spaceTopFromCenter < neededHeight && spaceBottomFromCenter > spaceTopFromCenter ) {
					align = 'end';
				}
			}

			else if( align === 'end' ){
				// Открывается вниз: если не влезает, а сверху места больше — кидаем в start
				if ( spaceBottomFromCenter < neededHeight && spaceTopFromCenter > spaceBottomFromCenter ) {
					align = 'start';
				}
			}

		}

		// =========================================================
		// ЭТАП 2: Горизонтальная ось ( left / right )
		//		   Может выбросить side в top или bottom
		// =========================================================
		else if( side === 'right' || side === 'left' ){

			let flipAlign = side === 'left' ? 'end' : 'start';

			let topOverflow = false;
			let bottomOverflow = false;

			if( align === 'start' ){

				// Верх тултипа привязан к верху overlay, низ растет вниз
				topOverflow = space.top < offset;
				bottomOverflow = ( space.bottom + rect.overlay.height ) < ( rect.tooltip.height + offset );

			}

			else if( align === 'end' ){

				// Низ тултипа привязан к низу overlay, верх растет вверх
				topOverflow = ( space.top + rect.overlay.height ) < ( rect.tooltip.height + offset );
				bottomOverflow = space.bottom < offset;

			}

			else if( align === 'center' ){

				// Тултип центрирован по высоте overlay
				let overhangY = Math.max( 0, ( rect.tooltip.height - rect.overlay.height ) / 2 ) + offset;
				topOverflow = space.top < overhangY;
				bottomOverflow = space.bottom < overhangY;

			}

			if( topOverflow || bottomOverflow ){

				// Если вылезает сверху -> кидаем вниз ('bottom')
				// Если вылезает снизу -> кидаем наверх ('top')

				if( topOverflow && !bottomOverflow ){

					side = 'bottom';

				}

				else if ( bottomOverflow && !topOverflow ){

					side = 'top';

				} 

				else {

					// Если не влезает ни туда, ни туда — выбираем где больше места
					side = space.bottom >= space.top ? 'bottom' : 'top';

				}

				// Базовый align при сбросе наверх/вниз — 
				// start: если перекинули справа
				// end: если перекинули слева
				align = flipAlign;

			}

			else {

				// По вертикали влезает — проверяем ширину (лево <-> право)
				let oppositeSide = side === 'right' ? 'left' : 'right';

				if( !fits[side] ){

					if( fits[oppositeSide] ){

						side = oppositeSide;

					} else {

						side = ( fits.bottom || space.bottom >= space.top ) ? 'bottom' : 'top';

						align = flipAlign;

					}

				}

			}

		}

		// =========================================================
		// ЭТАП 3: Вертикальная ось ( top / bottom )
		// =========================================================
		if( side === 'top' || side === 'bottom' ){

			let neededHeight = rect.tooltip.height + offset;
			let scrollY = window.scrollY;
			let docHeight = document.documentElement.scrollHeight;

			// Сколько всего места в документе с учетом прокрутки
			let docSpaceTop = rect.overlay.top + scrollY;
			let docSpaceBottom = docHeight - ( rect.overlay.bottom + scrollY );

			// 3.1. Зеркалим сторону (верх <-> низ)
			if( side === 'bottom' && !fits.bottom ){

				// Либо во вьюпорте сверху влезает, либо снизу уперлись в дно всей страницы, а сверху в документе место есть
				if ( fits.top || ( docSpaceBottom < neededHeight && docSpaceTop >= neededHeight ) ) {

					side = 'top';

				}

			}

			else if( side === 'top' && !fits.top ){

				// Либо во вьюпорте снизу влезает, либо сверху вылезли за начало страницы, а снизу в документе место есть
				if ( fits.bottom || ( docSpaceTop < neededHeight && docSpaceBottom >= neededHeight ) ) {

					side = 'bottom';

				}

			}

			// 3.2. Корректируем горизонтальный align (start <-> end или center -> start/end)
			let spaceForStart = space.right + rect.overlay.width; // Прижат слева, растет вправо
			let spaceForEnd = space.left + rect.overlay.width;    // Прижат справа, растет влево
			let neededWidth = rect.tooltip.width + offset;

			if( align === 'start' && spaceForStart < neededWidth && spaceForEnd > spaceForStart ){

				align = 'end';

			}

			else if( align === 'end' && spaceForEnd < neededWidth && spaceForStart > spaceForEnd ){

				align = 'start';

			}

			else if( align === 'center' ){

				let overhangX = Math.max( 0, ( rect.tooltip.width - rect.overlay.width ) / 2 ) + offset;

				if( space.left < overhangX && space.right > space.left ) {

					align = 'start';

				}

				else if( space.right < overhangX && space.left > space.right ){

					align = 'end';

				}

			}

		}


		//console.log( { prop, space, fits, side, align } );

		let targetClass = `${side} ${align}`;

		if ( overlay.className !== targetClass ) {

			overlay.className = targetClass;

		}

	}


	displayHTML( html ){

		let { main } = this.nodes;

		let htmlNode = document.createElement( 'div' );

		htmlNode.innerHTML = html;

		main.append( htmlNode );

		return main;

	}

	displayItems( items, opts, imap, parentNode = null ){

		this.opts = opts;

		if( !parentNode ) parentNode = this.nodes.main;

		return super.displayItems( items, opts, imap, parentNode );

	}


	open(){

		let { container, events: { open }, nodes: { backdrop } } = this;

		let standardProcessing = true;

		let e = {

			preventStandard: () => standardProcessing = false, 

			tooltip: this

		};

		open?.( e );

		if( standardProcessing ){

			backdrop.showPopover();

			container.showPopover();

			Page.layers.add( container );

		}

		return this;

	}

	confirm( action, context, originalEvent ){

	  let { events: { confirm } } = this;

	  let standardProcessing = true;

	  let e = {
			tooltip: this,
			action,
			context,
			originalEvent,
			preventStandard: () => standardProcessing = false
		};

		confirm?.( e );

		if( standardProcessing ){

			this.close( 'confirmButton' );

		}

	}

	close( reason = 'programmatic' ){

		let { container, events: { close }, nodes: { backdrop }  } = this;

		let unpreventableReasons = [ 'pressEscape' ];

		let canPrevent = !unpreventableReasons.includes( reason );

		let standardProcessing = true;

		let e = {

			preventStandard: () => {

				if( canPrevent ) standardProcessing = false;

			},

			reason,

			tooltip: this

		};

		close?.( e );

		if( standardProcessing ){

			Page.layers.remove( container );

			backdrop?.hidePopover?.();

			container?.hidePopover?.();

			return true;

		}

		return false;

	}

	destroy(){

		let { nodes } = this;

		this.container?.remove?.();

		this.anchorNode = null;


		nodes.backdrop?.remove?.();
		nodes.backdrop = null;

		nodes.main.remove();
		nodes.main = null;

		nodes.overlay.remove();
		nodes.overlay = null;


		this.flipObserver?.disconnect?.();

		this.eventControl?.abort?.();

		this.eventControl = null;


		this.disconnect();

	}

	// ==========================================
	// СТАТИЧЕСКИЕ МЕТОДЫ

	static show( prop, events, anchorNode ){

		return new Tooltip( prop, events, anchorNode ).open();

	}

	// ==========================================
	// СТАНДАРТНЫЕ ТУЛТИПЫ

	static confirm( payload, confirm, anchorNode ){

		//console.log( '[ Tooltip::confirm ]' );

		let { text, confirmButtons, cancelButton, ...prop } = payload;

		prop.id ??= 'tooltipConfirm';
		
		let { layout = 'inline' } = prop; // inline ( в одну линию, row, wrap ), stacked ( стопкой, column ), adaptive ( на мобиле стопкой, на десктопе в линию )

		let buttons = core.isArray( confirmButtons ) ? confirmButtons : [ confirmButtons ]; // Тут может быть строка, prop контрола Button или массив этих значений

		let items = {};

		let buttonKeys = [];


		buttons.forEach( ( button, i ) => {

			let item = controlCore.normalizeButtonProp( button );

			item.isTooltipConfirm = true;

			let key = `btn${i}`;

			items[ key ] = item;

			buttonKeys.push( key );

		});

		if( cancelButton ){

			let key = 'cancelButton';

			let item = controlCore.normalizeButtonProp( cancelButton );

			item.isTooltipCancel = true;

			items[ key ] = item;

			buttonKeys.push( key );

		}

		let imap = { 'section.confirm':
			{ [`btn-group.${ layout }`]:
				buttonKeys
			}
		};

		let open = ( e ) => {

			let { tooltip } = e;

			tooltip.displayItems( items, {}, imap );

			let section = tooltip.nodes.main.querySelector( 'section.confirm' );

			if( text ){

				section.insertAdjacentHTML( 'afterbegin', `<label>${ sanitizerHtml( text ) }</label>` );

			}

		};

		return Tooltip.show( prop, { open, confirm }, anchorNode );

	}

}


bobber.controls.register( 'bobber.tooltip', Tooltip );

//console.log( '[ Tooltip:: Инициализация модуля ]' );

export { Tooltip };


/* Описание, Примеры, Examples

	=============================================================================
	Тултип для подтверждения удаления, выводится около кнопки удаления ( крестик )
	Вариант 1. Полный конфиг
	=============================================================================

	let prop = {
		id: 'tooltipConfirm',
		placement: 'left',
	};

	let imap = { 'section.confirm':
		{ 'btn-group.gap':
			[ 'confirm', 'cancel' ]
		}
	};

	let items = {

		confirm: {
			type: 'button',
			role: 'confirm',
			title: 'Удалить',
			className: 'btn-danger',
			icon: 'glyphicon-trash',
			isTooltipConfirm: true
		},

		cancel: {
			type: 'button',
			role: 'cancel',
			title: 'Нет',
			isTooltipCancel: true
		},

	};

	open = ( e ) => {

		let { tooltip } = e;

		tooltip.displayItems( items, {}, imap );

		let section = tooltip.nodes.main.querySelector( 'section.confirm' );

		section.insertAdjacentHTML( 'afterbegin', "<label>Удалить чек?</label>" );

	};


	open = ( e ) => {

		let { tooltip } = e;

	};


	confirm = ( e ) => {

		let { tooltip, action, context } = e;

		// action -> Имя или роль нажатой кнопки

		// context -> Инстанс контрола Button

	};

	close = ( e ) => {

		let { tooltip } = e;

	};


	Tooltip.show( prop, { open, confirm, close }, button );

	=============================================================================
	Тултип для подтверждения удаления, выводится около кнопки удаления ( крестик )
	Вариант 2. Сокращённый конфиг
	=============================================================================

	Tooltip.confirm( {

		id: 'tooltipDeleteConfirm',		// -> id элемента тултип, будет записан в аттрибут id: default: tooltipConfirm;

		placement: 'left',

		layout: 'inline',				// -> Как выводить кнопки. inline, stacked, adaptive. default: inline

		text: 'Удалить чек?',			// -> Если указан, то будет выведен над кнопками. default: "";

		confirmButtons: {				// -> Список кнопок подтверждения. Может быть одна или несколько. Передаются или prop контрола Button или текст кнопки строкой
			title: 'Удалить',
			className: 'btn-danger',
			icon: 'glyphicon-trash'
		},

		cancelButton: 'Нет',			// -> Пизнак выводить или нет кнопку отмены. Если задано, то кнопка будет выведена с текстом из войства. default: "";

		prop.backdropLocked: false		// -> Блокировать закрытие по клику на backdrop: default: false;

	}, ( e ) => {

		//....................................................

	}, button );


	=============================================================================
	Тултип для актион кнопок сущности: добавление, удаление и прочее, выводится снизу энтети
	Вариант3. Сокращённый конфиг
	=============================================================================

	let payload = {
		id: 'tooltipActions',
		placement: 'bottom',
		layout: 'adaptive',
		confirmButtons: [
			{
				name: 'edit',
				title: 'Редактировать',
				icon: 'bi-pencil-square',
				className: 'btn-success'
			},
			{
				name: 'delete',
				title: 'Удалить',
				icon: 'glyphicon-trash',
				className: 'btn-danger'
			},
			{
				name: 'add-tag',
				title: 'Добавить тег',
				icon: 'bi-tags'
			}
		]
	};

	let confirm = ( e ) => {

		if ( e.action === 'edit' ){

			//....................................................

		} else

		if ( e.action === 'delete' ){

			//....................................................

		} else

		if ( e.action === 'add-tag' ){

			//....................................................

		}

	};

	Tooltip.confirm( payload, confirm, entity );



*/