
// import { RefInput } from '/lib/bobber/control/refInput/index.js';


import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import { Input } from '/lib/bobber/control/input/index.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';


import '/lib/bobber/control/input/modifiers/inputSelectionFromList/index.js';


"use strict";


let scopeNameClass = 'RefInput';

class RefInput extends Input {

	#valueRef = null;

	constructor( prop, opts, parent ){

        super( prop, opts, parent );

		prop[ 'pathRef' ] ??= prop.pathData + 'Ref';

		prop[ 'placeholder' ] ??= 'Выберите значение из списка',

		this.wait.sourceProvider.incOne();

		this.hydratePathRef();

    }

	initWaitGateRegistry(){

		super.initWaitGateRegistry();

		////////////////////////////////////////////////////////
		// Ожидание пдключения sourceProvider
		this.wait.addGate( 'sourceProvider', {

			waitingResult: () => this.sourceProvider

		});

	}


	attachAutoModifiers(){

        let { prop } = this;


		if( [ 'entityList', 'pathEntityList' ].some( s => s in prop ) ){

			prop.dataAs ??= prop.valueInList ?? 'id'; // По умолчнию в инпуте подставляется title

		}


		super.attachAutoModifiers();


		let hasSelectionFromListModifier = false;

		prop.modifiers.forEach( modifier => {

			if( modifier.name == 'inputSelectionFromList' ){

				modifier.restrictValuesToList = true;
				modifier.showNotFoundMessage = true;

				hasSelectionFromListModifier = true;

			} else

			if( modifier.name === 'inputMultipleValues' ){

				modifier.name = 'inputMultipleValueRefs';
				modifier.path = '/lib/bobber/control/refInput/';

			}

		});

		if( !hasSelectionFromListModifier ){

			console.error( `[ RefInput:${prop.name} ]`, 'не задан обязательный модификатор списка выбора!' );

		}

	}


	buildInputNode( e ){

		let input = super.buildInputNode( e ); 

		input.type = 'text'; // Всегда текстовые инпуты даже если тип number

		return input;

	}


	subscribeEventHandlers(){

		super.subscribeEventHandlers();


		let { prop, container } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );


		handlers.control( `${prop.name}`, 'data-changing', async ( control, ctx ) => {

			if( ctx.originalEvent.detail.control !== this ) return;
			
			let { finalRef } = ctx.originalEvent.detail;

			this.setDataValueRef( finalRef, false );

			// console.log( [ `[RefInput] control.data-changing.${prop.name}` ], { control, ctx } );

        }, this, scopeNameClass );


	}


	setDataValueRef( ref ){

		let { prop, opts } = this;

		if( ref === undefined ){

			valueByPath.remove( opts, prop.pathRef );

		} else {

			valueByPath.set( opts, prop.pathRef, ref );

		}

		this.setValueRef( ref );

	}


	setValueRef( ref ){

		this.#valueRef = ref ?? undefined;

	}


	syncDataValue( reason ){

		if( !this.isModified() ) return;

		let { sourceProvider } = this?.modifiers?.inputSelectionFromList ?? {};


		let finalValue = this.normalizeValue( this.value );


		this.wait.runTrack( 'controlBusy', async () => {

			let finalRef = await sourceProvider.identifyItem( finalValue );

			let { name } = this.prop;

			let initialValue = finalValue;

			let displayValue = this.getDisplayValueForRef( finalRef );

			let detail = { control: this, name, reason, finalValue, finalRef, displayValue, initialValue };

			EventHandlers.emit( this.container, 'data-changing', detail );

		});


	}

	get dataValueRef(){

		// console.log( '[ RefInput: get dataValueRef() ]' );

		return valueByPath.get( this.opts, this.prop.pathRef, undefined );

    }

	get valueRef(){

		// console.log( '[ RefInput: get valueRef() ]', { optsValue: this.opts.data?.[ this.prop.name ], optsValueRef: this.opts.data?.[ `${this.prop.name}Ref` ], '#valueRef': this.#valueRef });

		if( core.isFilled( this.#valueRef ) ){

			return this.#valueRef;

		} else {

			return this.dataValueRef;

		}

	}

	get displayValue(){

		// console.log( '[ RefInput: get displayValue() ]', { optsValue: this.opts?.data?.[ this.prop.name ], optsValueRef: this.opts.data?.[ `${this.prop.name}Ref` ] });

		if( [ undefined, null, '' ].includes( this.value ) ) return "";

		return this.getDisplayValueForRef( this.valueRef );

    }

	getDisplayValueForRef( ref ){

		return this.sourceProvider?.getItemPresent?.( ref ) ?? "";

	}

	clear(){

		super.clear();

		if( this.isEditing() && this.nodes.input ){

			this.setValueRef( undefined );

		}else{

			this.setDataValueRef( undefined );

		}

	}


	switchOpts( newOpts, withDependencies, applyCallbacks = [] ){

		let dataValueRef = structuredClone( this.dataValueRef );

		applyCallbacks.push( () => {

			this.setDataValueRef( dataValueRef );

		});

		super.switchOpts( newOpts, withDependencies, applyCallbacks );

	}


	hydratePathRef( onlyUnfilled = true ){ // Заполняет данные ссылок в prop.pathRef, если их там нет

		if( core.isFilled( this.dataValueRef ) && onlyUnfilled ) return;


		this.wait.runTrack( [ 'controlBusy', 'controlReady' ], async () => {

			let sourceProvider = await this.wait.sourceProvider.getWhenReady();

			let dataValueRef = await sourceProvider.hydrateItems( this.dataValue );

			if( dataValueRef ){

				this.setDataValueRef( dataValueRef );

			}

		});

	}


	get sourceProvider(){

		return this?.modifiers?.inputSelectionFromList?.sourceProvider;

	}


}


bobber.controls.register( 'bobber.refInput', RefInput );


console.log( '[ RefInput:: Инициализация модуля ]' );

export { RefInput };
