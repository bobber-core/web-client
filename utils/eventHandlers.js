
// import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import { MediaEvents } from '/lib/bobber/utils/mediaEvents.js';


let nodeHandlers = new WeakMap;

let ownerRegistry = new WeakMap;

let eventAwaiters = new WeakMap(); // <-- Реестр промисов для асинхронных событий


let mediaRegistry = {

	check: new WeakSet(),

	list: []

}

let mediaEvents = new MediaEvents();



class EventHandlers{

	eventControl = new AbortController();

	owner = null; // Контрол инициатор

	container = null; // Дом элемент, слушатель событий

	attachedTypes = new Set();

	constructor( container, owner = null ){

		this.owner = owner;

		this.container = container;

		nodeHandlers.set( this.container, { handlers: new Map, control: this } );

		for( let type of bobber.eventHandlerTypes.getKeys() ){

			this.attachEventType( type );

		}

	}

	attachEventType( type ){

		if( this.attachedTypes.has( type ) ) return;

		if( !bobber.eventHandlerTypes.getListeners( type ) ) return;

		this.attachedTypes.add( type );

		let { signal } = this.eventControl;

		this.container.addEventListener( type, e => {

			let dispatchers = bobber.eventHandlerTypes.getListeners( type );

			for( let dispatch of dispatchers ){

				let result = dispatch( e );

				if( result instanceof Promise ){

					eventAwaiters.get( e )?.push( result );

				}

			}

		}, { signal });

	}

	add( elen, name, event, fn, owner, uniquene ){

		this.attachEventType( event );
		
		uniquene ??= owner?.constructor?.name || 'Base'; // Уникальность используется для исключения дублей, важна при наследовании классов

		let { handlers } = nodeHandlers.get( this.container );

		let level = owner?.level ?? 0;

		let sequenceNumber = owner?.sequenceNumber ?? 0 ;

		let weakOwnerRef = new WeakRef( owner );

		let command = EventHandlers.getComand( elen, name, event );


		if( !handlers.has( command) ) handlers.set( command, {

			pipeline: [],
			uniqueKeys: new Set()

		});

		let { pipeline, uniqueKeys } = handlers.get( command );


		let uniqueKey = `${command}_${uniquene}_${owner.instanceId}`;

		if ( uniqueKeys.has( uniqueKey ) ) return false;

		uniqueKeys.add( uniqueKey );

		//console.log( '[EventHandlers.add]', { command, uniquene } );



		pipeline.push( { fn, weakOwnerRef, level, sequenceNumber } );

		// +- 2026-11-09
		//pipeline.sort( ( a, b ) => b.level - a.level ); // Выполняем строго по лесенке: от глубоких детей к родителям
		pipeline.sort( ( a, b ) => {

			// 1. Сначала по уровню контрола. 
			if( b.level !== a.level ){

				return b.level - a.level;

			}

			// 2. Потом по порядковому номеру. ( Используется в модификаторах )
			return b.sequenceNumber - a.sequenceNumber;

		});
		// +- 2026-11-09

		if( !ownerRegistry.has( owner) ) ownerRegistry.set( owner, [] );

		let registry = ownerRegistry.get( owner );

		registry.push( { pipeline, fn, uniqueKeys, uniqueKey } );


		return true;

	}

	media( name, event, fn, owner, uniquene ){

		let added = this.add( 'media', name, event, fn, owner, uniquene );

		if( !added ) return;

		let { container } = this;

		// Первоначальная инициализация
		let mediaMode = MediaEvents.getMediaMode( name );

		if( mediaMode ){

			let command = EventHandlers.getComand( 'media', name, event );

			let rootEvent = { detail: { mediaMode } };

			let flowContext = EventHandlers.newFlowContext( container, command, null, rootEvent );

			fn( container, flowContext );

			//EventHandlers.triggerNodeHandlers( container, command, container, null, rootEvent );

		}

		// Регистрация в регистре
		if( !mediaRegistry.check.has( container ) ){

			mediaRegistry.check.add( container );

			let weakСontainerRef = new WeakRef( container );

			mediaRegistry.list.push( weakСontainerRef );

		};

		if( mediaEvents.connected.has( name ) ) return;

		// Подключаем событие
		mediaEvents.attachEvent( name, ( name, event, e, detail ) => {

			let command = EventHandlers.getComand( 'media', name, event );

			//console.log( '[ mediaEvents.attachEvent ]', { command, container, e } );

			mediaRegistry.list = mediaRegistry.list.filter( weakСontainerRef => {

				let container = weakСontainerRef.deref();

				if( !container ) return false; // Если объект удален сборщиком мусора — удаляем из массива

				if( !container.isConnected ) return true; // Если DOM-элемент отмонтирован пропускаем, но ссылку пока держим

				let rootEvent = { detail };

				EventHandlers.triggerNodeHandlers( container, command, container, e, rootEvent );

				return true;

			});

		});

	}

	button( name, event, fn, owner, uniquene ){

		this.add( 'button', name, event, fn, owner, uniquene );

	}

	area( name, event, fn, owner, uniquene ){

		 this.add( 'area', name, event, fn, owner, uniquene );

	}

	control( name, event, fn, owner, uniquene ){

		 this.add( 'control', name, event, fn, owner, uniquene );

	}

	entity( name, event, fn, owner, uniquene ){

		 this.add( 'entity', name, event, fn, owner, uniquene );

	}

	isControlOwner( owner ){

		return this.owner && this.owner === owner;

	}

	static getComand( elen, name, event ){
		
		return `${elen}:${event}[${name}]`;
		
	}

	static getNodeHandlers( container ){

		return nodeHandlers.get( container );;

	}

	static async triggerNodeHandlers( container, command, element, originalEvent, rootEvent = null ){

		//console.log( '[ triggerNodeHandlers ]', { container, command, element, originalEvent, rootEvent }  );

		rootEvent ??= originalEvent;

		let state = {
			handled: false,
			isStopped: false,
			isSuspended: false,
			originalEvent
		};


		let { handlers } = nodeHandlers.get( container ) ?? {};

		if( !handlers ) return state;


		let { pipeline } = handlers.get( command ) ?? {};

		if ( core.isEmpty( pipeline ) ) return state;


		let flowContext = EventHandlers.newFlowContext( container, command, originalEvent, rootEvent );

		//console.log( '[triggerNodeHandlers]', { element, flowContext } );

		for( let handler of pipeline ){

			if ( flowContext.isStopped ) break;


			flowContext.owner = handler.weakOwnerRef.deref();

			if( !flowContext.owner ) continue;


			state.handled = true;

			await handler.fn( element, flowContext );

		}

		flowContext.owner = null;

		state.isStopped = flowContext.isStopped;
		state.isSuspended = flowContext.isSuspended;

		return state;

	}

	static newFlowContext( container, command, originalEvent, rootEvent ){

		return {

			container, command, originalEvent, rootEvent,

			isSuspended: false, // Флаг: событие поднято выше, но его обработка заморожена нижними слоями
			isStopped: false,   // Флаг: полностью уничтожить конвейер выполнения

			suspend() { this.isSuspended = true; }, // Заморозить выполнение у родителей верхних уровней
			resume() { this.isSuspended = false; }, // Возобновить
			stop() { this.isStopped = true; }       // Остановить движение вверх

		};

	}

	static removeOwnerHandlers( owner ) {

		if ( !owner || !ownerRegistry.has( owner ) ) return;

		let registry = ownerRegistry.get( owner );

		registry.forEach( ( { pipeline, fn, uniqueKeys, uniqueKey  } ) => {

			let index;

			while( ( index = pipeline.findIndex( s => s.fn === fn ) ) !== -1){

				pipeline.splice( index, 1 );

			}

			uniqueKeys?.delete?.( uniqueKey );

		});

		ownerRegistry.delete( owner );

		//console.log( `[КэшМастер] Все хендлеры для owner уровня ${owner.level} вырезаны из пайплайнов.`,  { owner } );

	}

	static emit( target, type, detail ){

		if( !target ) return;

		let event = new CustomEvent( type, { bubbles: true, detail } );

		target.dispatchEvent( event );

	}

	static async emitAwait( target, type, detail = {} ){ // ++ 2026-11-27 Добавлял для проверки значений в инпуте input-validate

		if( !target ) return;

		let event = new CustomEvent( type, { bubbles: true, detail } );

		let promises = [];

		eventAwaiters.set( event, promises );

		try {

			target.dispatchEvent( event );

			if( promises.length > 0 ){

				await Promise.all( promises );

			}

		}

		finally {

			eventAwaiters.delete( event );

		}

		return event;

	}

	static getMaps(){
		
		return { nodeHandlers, ownerRegistry }
		
		
	}

}

bobber[ 'EventHandlers' ] = EventHandlers;

bobber.eventHandlerTypes.register( "focusout", async e => { // ++ 2026-11-25

	let { currentTarget, target } = e;

	let selector = '[data-area], [data-control], [data-entity]';

	let element = target.closest( selector );

	while( element && currentTarget.contains( element ) ){

		let state = await process( element );

		if( state?.isStopped ) break;

		element = element.parentElement?.closest( selector );

	}

	async function process( element ){

		let elem, name, type = "focusout";

		if( element.matches( '[data-area]' ) ){

			elem = 'area';
			
			name = element?.dataset?.area;

		} else

		if( element.matches( '[data-control]' ) ){
			
			elem = 'control';
			
			name = element?.dataset?.control;

		} else

		if( element.matches( '[data-entity]' ) ){
			
			elem = 'entity';
			
			name = element?.dataset?.entity;

		}

		if( !name ) return;

		let command = `${elem}:${type}[${name}]`;

		return await EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

	}

});

bobber.eventHandlerTypes.register( "focusin", e => { // focusin

	let { currentTarget, target } = e;

	let element = target.closest( '[data-area], [data-control], [data-entity]' );

	if( !element ) return;

	let elem, name, type = "focusin";

	if( element.matches( '[data-area]' ) ){

		elem = 'area';

		name = element?.dataset?.area;

	} 

	else if( element.matches( '[data-control]' ) ){

		elem = 'control';

		name = element?.dataset?.control;

	} 

	else if( element.matches( '[data-entity]' ) ){

		elem = 'entity';

		name = element?.dataset?.entity;

	}

	//console.log( ' [ EventHandlers.addListenerType ] ', { elem, type, name }, {e} );

	if( name ){

		let command = `${elem}:${type}[${name}]`;

		return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

	}

});

bobber.eventHandlerTypes.register( 'click', async e => { // Нажатие кнопки


	let { currentTarget, target } = e;


	let selector = 'button, [data-area], [data-entity]';

	let element = target.closest( selector );

	// До первого найденого варианта с заданными хендларами
	while( element && currentTarget.contains( element ) ){

		let state = await process( element );

		if( state?.handled ) break;

		element = element.parentElement?.closest( selector );

	}


	async function process( element ){

		let elem, name, type = "click";

		if( element.matches( 'button' ) ){

			elem = 'button';

			name = element?.name || element?.dataset.role;

		} else

		if( element.matches( '[data-area]' ) ){

			elem = 'area';

			name = element?.dataset?.area;

		} else

		if( element.matches( '[data-entity]' ) ){

			elem = 'entity';

			name = element?.dataset?.entity;

		}

		//console.log( ' [ EventHandlers.addListenerType ] ', { elem, type, name, nodeHandlers } );

		if( !name ) return;


		let command = `${elem}:${type}[${name}]`;

		return await EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

	}

});

bobber.eventHandlerTypes.register( "pointerdown", e => { // pointerdown

	let { currentTarget, target } = e;

	let element = target.closest( 'button, [data-area], [data-entity]' );

	if( !element ) return;
	//if( !element || !currentTarget.contains( element ) ) return;

	let elem, name, type = "pointerdown";

	if( element.matches( 'button' ) ){

		elem = 'button';

		name = element?.name || element?.dataset.role;

	} else

	if( element.matches( '[data-area]' ) ){

		elem = 'area';

		name = element?.dataset?.area;

	} else

	if( element.matches( '[data-entity]' ) ){

		elem = 'entity';

		name = element?.dataset?.entity;

	}

	//console.log( ' [ EventHandlers.addListenerType ] ', { elem, type, name, nodeHandlers } );

	if( name ){

		let command = `${elem}:${type}[${name}]`;

		return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

	}

});

bobber.eventHandlerTypes.register( 'data-changing', async e => { // При изменении данных (всплывает по иерархии контролов/сущностей)

	let { currentTarget, target } = e;

	let selector = '[data-control], [data-entity]';

	let element = target.closest( selector );

	while( element && currentTarget.contains( element ) ){

		let state = await process( element );

		if( state?.isStopped ) break;

		element = element.parentElement?.closest( selector );

	}

	async function process( element ){

		let elem, name, type = 'data-changing';

		if( element.matches( '[data-control]' ) ){

			elem = 'control';
			name = element?.dataset?.control;

		} else if( element.matches( '[data-entity]' ) ){

			elem = 'entity';
			name = element?.dataset?.entity;

		}

		if( !name ) return;

		let command = `${elem}:${type}[${name}]`;

		return await EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

	}

});

bobber.eventHandlerTypes.register( 'data-changed', async e => { // Изменение данных (всплывает по иерархии контролов/сущностей)

	let { currentTarget, target } = e;

	let selector = '[data-control], [data-entity]';

	let element = target.closest( selector );

	while( element && currentTarget.contains( element ) ){

		let state = await process( element );

		if( state?.isStopped ) break;

		element = element.parentElement?.closest( selector );

	}

	async function process( element ){

		let elem, name, type = 'data-changed';

		if( element.matches( '[data-control]' ) ){

			elem = 'control';
			name = element?.dataset?.control;

		} else if( element.matches( '[data-entity]' ) ){

			elem = 'entity';
			name = element?.dataset?.entity;

		}

		if( !name ) return;

		let command = `${elem}:${type}[${name}]`;

		return await EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

	}

});


bobber.eventHandlerTypes.register( 'data-changing______удалить', e => { // При изменении данных. Есть возможность отменить

	let { currentTarget, target } = e;

	let element = target.closest( '[data-control], [data-entity]' );

	if( !element ) return;

	let elem, name, type = "data-changing";

	if( element.matches( '[data-control]' ) ){

		elem = 'control';

		name = element?.dataset?.control;

	} 

	else if( element.matches( '[data-entity]' ) ){

		elem = 'entity';

		name = element?.dataset?.entity;

	}

	//console.log( ' [ EventHandlers.addListenerType ] ', { elem, type, name }, {e} );

	if( name ){

		let command = `${elem}:${type}[${name}]`;

		return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

	}

});

bobber.eventHandlerTypes.register( 'data-changed______удалить', e => { // Изменение данных. Происходит после фиксации изменения

	let { currentTarget, target } = e;

	let element = target.closest( '[data-control], [data-entity]' );

	if( !element ) return;

	let elem, name, type = "data-changed";

	if( element.matches( '[data-control]' ) ){

		elem = 'control';

		name = element?.dataset?.control;

	} 

	else if( element.matches( '[data-entity]' ) ){

		elem = 'entity';

		name = element?.dataset?.entity;

	}

	//console.log( ' [ EventHandlers.addListenerType ] ', { elem, type, name }, {e} );

	if( name ){

		let command = `${elem}:${type}[${name}]`;

		return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

	}

});


console.log( '[ EventHandlers:: Инициализация модуля ]' );

export { EventHandlers };


