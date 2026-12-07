
// import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';


import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { WaitGate } from '/lib/bobber/utils/waitGate.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


let instanceCounter = 0;


class BaseControl{

	ctr = this;

	container = null;

	instanceId = ++instanceCounter;

	constructor( prop, opts, parent ){

		this.opts = opts ?? {};
		this.prop = prop ?? {};

		this.initWaitGateRegistry();

		this.setHierarchy( parent );

	}

	async warmup(){

		// Если инстанс создан только для прогрева (без getContainer), запускаем модификаторы и ждём готовности

		this.initModifiers();

		// <<-+ 2026-11-30
		//-- this.wait.controlReady.doneOne();

		//-- await this.wait.controlReady.getWhenReady();
		await this.wait.controlBusy.getWhenReady();
		// -+>> 2026-11-30

	}


	initWaitGateRegistry(){

		let wait = this.wait = new WaitGate();

		////////////////////////////////////////////////////////
		// Ожидание готовности контрола.
		// Завершается когда контрол получает контейнер,
		// т.е. после размещения в DOM
		this.wait.addGate( 'controlReady', {
			waitingResult: () => this
		});

		////////////////////////////////////////////////////////
		// Асинхронные операции
		this.wait.addGate( 'controlBusy', {
			onStart: () => this.toggleSkeletonState?.( true ),
			onComplete: () => {

				this.toggleSkeletonState?.( false );

				this.syncDisplayValue?.();

			}
		});

		////////////////////////////////////////////////////////
		// Асинхронные операции при потере фокуса
		// Принимающие фокус от контрола должны дождаться завершения операции
		this.wait.addGate( 'controlLosesFocus', {

			onStart: () => this.container.classList.add( 'is-loses-focus' ),

			onComplete: () => this.container.classList.remove( 'is-loses-focus' )

		} );

	}

	setHierarchy( parentControl ){

		if( parentControl ){ // Топология вложенности

			this.parentControl = parentControl;

			this.level = ( parentControl.level ?? 0 ) + 1; // Уровень: Родитель + 1

		} else {

			this.parentControl = null;

			this.level = 0;

		}

	}

	closestControl( target ){

		let current = this;

		while( current ){

			if( current === target ) return current;

			current = current.parentControl;

		}

		return null;

	}


	getParentEventHandlers( container ){

		let { parentControl } = this;

		if( parentControl ){

			let { eventHandlers } = parentControl;

			if( eventHandlers ){

				return eventHandlers;

			} else {

				return parentControl.getParentEventHandlers( container );

			}

		}


		container ??= document.querySelector( 'body' );

		let { control } = EventHandlers.getNodeHandlers( container ) ?? {};

		if( control ){

			return control;

		} else {

			return new EventHandlers( container, this );

		}

	}

	displayItems( items, opts, imap, parentNode ){

		this.controlsList ??= [];

		let { controlsList } = this;

		controlCore.displayItems( items, opts, imap, parentNode, {

			parentControl: this, controlsList

		});

		return { controlsList, parentNode };

	}

	attachItems(){

		this.controlsList ??= [];

		let { prop, opts, container, controlsList } = this;

		let { items = null } = opts;

		controlCore.attachItems( items, opts, container, {

			parentControl: this, controlsList

		});

		return controlsList;

	}



	initModifiers__delete(){ // -- 2026-12-04 При добавлении пресетов в датеИнпут

		if( !this.prop.modifiers ) return ;

		let { modifiers = [] } = this.prop;

		if( modifiers.length === 0 ) return;

		this.modifiers ??= {};

		modifiers.forEach( ( config, index ) => {

			this.wait.runTrack( [ 'controlBusy', 'controlReady' ], async () => {

				let ModifierClass = await bobber.modifiers.get( config );

				if( !ModifierClass ) return new Promise( () => {} );

				this.modifiers[ config.name ] = new ModifierClass( config, this, index + 1 );

			});

		});

	}

	initModifiers__delete(){ // -- 2026-12-07 При добавлении модификатора виртуальной клавиатуры

		if( !this.prop.modifiers ) return;

		let { modifiers = [] } = this.prop;

		if( modifiers.length === 0 ) return;

		this.modifiers ??= {};

		this.wait.runTrack( [ 'controlBusy', 'controlReady' ], async () => {

			let loadedClasses = await Promise.all(

				// Прогреваем все модификаторы перед инициализацией
				modifiers.map( config => bobber.modifiers.get( config ) )

			);

			modifiers.forEach( ( config, index ) => {

				let ModifierClass = loadedClasses[ index ];

				if( !ModifierClass ) return;

				this.modifiers[ config.name ] = new ModifierClass( config, this, index + 1 );

			});

		});

	}

	initModifiers(){ // ++ 2026-12-07

		let { modifiers = [] } = this.prop;

		this.modifiers ??= {};

		this.wait.runTrack( [ 'controlBusy', 'controlReady' ], async () => {

			if( modifiers.length > 0 ){

				await this.addModifiers( modifiers );

			}

			if( this.container ){

				await EventHandlers.emitAwait( this.container, 'control-modifiers-ready', {
					control: this
				});

			}

		});

	}

	async addModifiers( configs = [] ){

		if( !Array.isArray( configs ) || configs.length === 0 ) return [];

		return Promise.all( configs.map( config => this.addModifier( config ) ) );

	}

	async addModifier( config ){

		if( !config?.name ) return null;

		this.modifiers ??= {};

		let { name } = config;

		if( this.modifiers[ name ] ) return this.modifiers[ name ];

		await this.wait.runTrack( [ 'controlBusy', 'controlReady' ], async () => {

			let ModifierClass = await bobber.modifiers.get( config );

			if( !ModifierClass || this.modifiers[ name ] ) return;

			let sequenceNumber = Object.keys( this.modifiers ).length + 1;

			this.modifiers[ name ] = new ModifierClass( config, this, sequenceNumber );

		});

		return this.modifiers[ name ] ?? null;

	}







	initStrategy( type, config, callback ){

		this.strategies ??= {};

		this.wait.runTrack( [ 'controlBusy', 'controlReady' ], async () => {

			let StrategyClass = await bobber.strategies.get(  type, config  );

			if( !StrategyClass ) return new Promise( () => {} );

			let instance = new StrategyClass( config, this );

			this.strategies[ type ] = instance;

			callback?.( instance );

		});

	}


	switchOpts( newOpts, withDependencies, applyCallbacks = [] ){

		let { modifiers = {} } = this;

		for( let modifier of Object.values( modifiers ) ){

			modifier?.switchOpts?.( newOpts, withDependencies, applyCallbacks  );

		}

		this.opts = newOpts;

		applyCallbacks.forEach( applyFn => applyFn() );

	}



	disconnect(){

		 // Отключаем обработчики контрола
		 EventHandlers.removeOwnerHandlers( this );

		 // Отключаем обработчики модификаторов
		let { modifiers = {} } = this;

		for( let modifier of Object.values( modifiers ) ){

			EventHandlers.removeOwnerHandlers( modifier );

			modifier?.disconnect?.();

		}

		// Если контрол владелец eventHandlers то отписываемся от событий		
		if( this?.eventHandlers?.isControlOwner( this ) ){

			this.eventHandlers?.eventControl?.abort?.();
			this.eventHandlers = null;

		}

		bobber.untrackNodes( [ this.container ] );


		this.container = null;


		if( core.isFilled( this.controlsList ) ){

			this.controlsList.forEach( s => s?.disconnect?.() );

			this.controlsList = [];

		}


		this.wait.clearAll();

		//console.log( `[BaseControl: disconnect] Атом "${this.prop.name ?? this.prop.id}(${this.prop.type})" успешно отключен.` );

	}

	// setContainer -> findContainerNodes  // Подключение уже существующей разметки к контролу
	// getContainer -> buildContainerNodes // Создание разметки контрола

}



//console.log( '[ BaseControl::Регистрация событий в EventHandlers ]' );

bobber.eventHandlerTypes.register( 'control-modifiers-ready', async e => {

	let { currentTarget, target } = e;

	let element = target.closest( '[data-control]' );

	if( !element ) return;

	let name = element?.dataset?.control;

	if( !name ) return;

	let command = `control:control-modifiers-ready[${name}]`;

	return await EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

});



//console.log( '[ BaseControl:: Инициализация модуля ]' );

export { BaseControl };
