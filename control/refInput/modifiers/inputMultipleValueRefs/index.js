
// import '/lib/bobber/control/refInput/modifiers/inputMultipleValueRefs/index.js';


import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import pointerHelper from '/lib/bobber/utils/pointerHelper/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';

import InputMultipleValuesModifier from '/lib/bobber/control/input/modifiers/inputMultipleValues/index.js';


import sheet from '/lib/bobber/control/input/modifiers/inputMultipleValues/index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";



let	randomLoadingItemNodeWidth = () => {

	let min = 50, max = 90, step = 10;

	let steps = ( max - min ) / step;

	return min + ( Math.floor( Math.random() * ( steps + 1 ) ) * step );

}


let scopeNameClass = 'Input:MultipleValueRefsModifier';

class InputMultipleValueRefsModifier extends InputMultipleValuesModifier{

	constructor( config, control ){

		super( config, control );

		this.control?.setValueRef?.( undefined );

		//console.log( `[ InputMultipleValueRefsModifier ]: constructor( config, control )` );

    }


    subscribeEventHandlers(){

		//console.log( '[ InputMultipleValueRefsModifier::Подписка на события EventHandlers ]', { this_: this } );

		let handlers = this.control.eventHandlers;

		handlers.button( 'clear', 'click', ( button, ctx ) => {

			if( bobber.elementInstances.get( button ) === this ){

				let itemNode = this.closestItemNode( button );

				if( !itemNode ) return;

				let index = Array.from( itemNode.parentNode.children ).indexOf( itemNode );

				if( index !== -1){

					this.removeItemDataListByIndex( index );

				}

				//console.log( '[ MultipleValues ] clear.click( modifier )', { button, index } );

			}

			else if( bobber.elementInstances.get( button ) === this.control ){

				core.queueMacrotask( () => this.renderMultipleList() );

				//console.log( '[ MultipleValues ] clear.click( control )', { button } );

			};

        }, this, scopeNameClass );

		handlers.button( 'move', 'pointerdown', ( button, ctx ) => {

			//console.log( '[move.pointerdown]', { button, ctx } );

			if( bobber.elementInstances.get( button ) !== this ) return;

			this.dragItemNode( button, ctx );

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-activate-editing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			ctx.originalEvent.detail.initialValue = '';

			ctx.originalEvent.detail.inputValue = '';

			this.control.setValue( '', false );

			this.control?.setValueRef?.( undefined );

			//console.log( [ `[InputMultipleValueRefsModifier] control.input-activate-editing.${this.name}` ], { container, ctx } );

        }, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-deactivate-editing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			//console.log( [ `control.input-deactivate-editing.${scopeNameClass}` ], { container, ctx } );

			let { control, reason } = ctx.originalEvent.detail;

			if( reason === "pressEnter" ){

				ctx.originalEvent.detail.reason = 'pressEnterMultiple'; // ++ 2026-11-16 как фикс от автоматического выбора при энтере в диалогах

				if( control.value ){

					core.queueMacrotask( () => {

						control?.focus?.();

					});

				}

			}

        }, this, scopeNameClass );

		handlers.control( `${this.name}`, 'data-changing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;


			let { detail } = ctx.originalEvent;

			let { finalValue, finalRef, displayValue }  = ctx.originalEvent.detail;


			detail.initialValue = '';

			this.addItemList( finalValue, finalRef, displayValue );


			detail.finalValue = this.dataValues;

			detail.finalRef = this.dataValuesRef;


			this.control.setValue( '', true );

			this.control.setValueRef( undefined );


			//console.log( [ `[InputMultipleValueRefsModifier] control.data-changing.${this.control.prop.name}` ], { container, ctx } );

        }, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-validate', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;


			let { detail } = ctx.originalEvent;

			if( detail.isValid ) return;

			// Тут нужно проверить случаи когда срабатывает валидация, а в значении у массив.
			// Родные валидаторы работают только на проверку одного значения

			let { control, value } = detail;

			if( !core.isArray( value ) ) return;

			let isValid = value.every( s => control.validate( s ) );

			if( isValid ){

				detail.forceValid();

			}

			console.log( [ `[InputMultipleValueRefsModifier] control.input-validate.${scopeNameClass}` ], "!!НЕОТДЕБАЖИНО", { container, ctx } );

		}, this, scopeNameClass );

	}


	async renderMultipleList(){

		let multipleListNode = this.getContainer();

		multipleListNode.replaceChildren();


		let { control, dataValues } = this;

		if( core.isEmpty( dataValues ) ) return;


		let valueItemsNodeRegistry = new Map();


		dataValues.forEach( value => {

			let { itemNode, labelNode } = this.buildMultipleItem( value, undefined, " " );


			itemNode.classList.add( 'is-loading' );
			
			labelNode.style.width = `${ randomLoadingItemNodeWidth() }px`;


			let valueItemsNode = valueItemsNodeRegistry.get( value );

			if( valueItemsNode ){

				valueItemsNode.push( itemNode );

			} else {

				valueItemsNodeRegistry.set( value, [ itemNode ] );

			}


			multipleListNode.append( itemNode );

		});


		let sourceProvider = await control.wait.sourceProvider.getWhenReady();

		try {

			let refs = await sourceProvider.hydrateItems( dataValues );

			refs.forEach( ( ref, index ) => {

				let value = dataValues[ index ];

				let displayValue = control.getDisplayValueForRef( ref );


				let valueItemsNode = valueItemsNodeRegistry.get( value ) ?? [];

				valueItemsNode.forEach( itemNode => {

					this.updateItemNode( itemNode, value, displayValue );

					itemNode.classList.remove( 'is-loading' );

				});

			});

		} catch ( e ) {

			console.error( `[ InputMultipleValueRefsModifier ] Ошибка групповой гидратации`, e );

			for( let itemNode of Array.from( valueItemsNodeRegistry.values() ).flat() ){

				let label = itemNode.querySelector( 'label' );

				if( label ) label.textContent = "Ошибка";

				itemNode.classList.remove( 'is-loading' );

			}

		}

	}



	buildMultipleItem( value, ref, displayValue ){

		let itemNode = controlCore.buildControlArea( this.datasetArea.item, 'div' );

		let { labelNode } = this.updateItemNode( itemNode, value, displayValue );

		return { itemNode, labelNode };

	}

	updateMultipleItem( value, ref, displayValue ){

		if( !this.config.uniqueValue ) return false;


		let { dataValues, dataValuesRef } = this;

		let index = dataValues.findIndex( s => this.itemsEqual( value, s ) );

		if( index !== -1 ){

			dataValues[ index ] = value;

			dataValuesRef[ index ] = ref;

			let container = this.getContainer();

			let itemNode = container.children[ index ];

			if( itemNode ){

				this.updateItemNode( itemNode, value, displayValue );

				return true;

			}

		}

		return false;

	}


	addItemList( value, ref, displayValue ){

		if( this.updateMultipleItem( value, ref, displayValue ) ) return;


		this.dataValues.push( value );

		this.dataValuesRef?.push( ref );


		let multipleListNode = this.getContainer();

		let { itemNode } = this.buildMultipleItem( value, ref, displayValue );

		multipleListNode.append( itemNode );

	}

	removeItemListByValue( value ){

		core.forEachReverse( this.getContainer().children, ( itemNode ) => {

			let context = bobber.nodeContexter.get( itemNode ) ?? {};

			if( this.itemsEqual( value, context.value ) ){

				this.destroyItemNode( itemNode );

			};

		});


		let dataValues = this.dataValues;

		let dataValuesRef = this.dataValuesRef;

		core.forEachReverse( dataValues, ( currentValue, index ) => {

			if( this.itemsEqual( value, currentValue ) ){

				dataValues.splice( index, 1 );

				dataValuesRef.splice( index, 1 );

			}

		});

	}

	removeItemDataListByIndex( index ){

		if( index < 0 ) return;


		let dataValues = this.dataValues;

		let [ value ] = dataValues.splice( index, 1 );


		let dataValuesRef = this.dataValuesRef;

		dataValuesRef.splice( index, 1 );


		let container = this.getContainer();

		let itemNode = container.children[ index ];

		this.destroyItemNode( itemNode );


		if( this.config.uniqueValue ){

			this.removeItemListByValue( value );

		}

	}

	dragItemNode( button, ctx ){

		let e = ctx.originalEvent;

		let itemNode = this.closestItemNode( button ); if( !itemNode ) return;

		if( !bobber.nodeContexter.get( itemNode ) ) return;


		let { signal } = pointerHelper.startDrag( e, itemNode, button );

		if( signal ){

			itemNode.addEventListener( 'drag', e => {

				let { startIndex, stopIndex } = e.detail;


				let { dataValues, dataValuesRef }  = this;


				[ dataValues, dataValuesRef ].forEach( list => {

					if( !list ) return;

					let [ value ] = list.splice( startIndex, 1 );

					list.splice( stopIndex, 0, value );

				});


				let { control } = this;

				let detail = { control, name: control.prop.name, finalValue: dataValues };

				EventHandlers.emit( control.container, 'data-changed', detail );

			}, { signal } );

		}

	}


	get dataValuesRef(){

		return this.getMultiValueListByPath( this.control.prop?.pathRef );

	}



	updateItemNode( itemNode, value, displayValue ){

		itemNode.replaceChildren();

		let labelNode = document.createElement( 'label' );

		labelNode.textContent = displayValue;

		itemNode.append( labelNode );

		itemNode.append( controlCore.buildControlButton( { role: 'move', icon: "bi-grip-vertical" }, this ) );
		itemNode.append( controlCore.buildControlButton( { role: 'clear', icon: "bi-x" }, this ) );

		bobber.nodeContexter.set( itemNode, { instance: this, value, displayValue } );

		return { labelNode };

	}


}


bobber.modifiers.register( 'inputMultipleValueRefs', InputMultipleValueRefsModifier );

console.log( '[ Input:InputMultipleValueRefsModifier:: Инициализация модуля ]' );

export default InputMultipleValueRefsModifier;
