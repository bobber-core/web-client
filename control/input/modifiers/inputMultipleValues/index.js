
// import '/lib/bobber/control/input/modifiers/inputMultipleValues/index.js';


import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import pointerHelper from '/lib/bobber/utils/pointerHelper/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';

import { BaseModifier } from '/lib/bobber/control/atoms/baseModifier/index.js';


import sheet from '/lib/bobber/control/input/modifiers/inputMultipleValues/index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'Input:MultipleValuesModifier';

class InputMultipleValuesModifier extends BaseModifier{

	container = null;

	datasetArea = {
		list: 'multiple-list',
		item: 'multiple-item'
	};

	constructor( config, control, sequenceNumber ){

		super( config, control, sequenceNumber );


		config.layout ??= "chips"; //  stacked ( отображаются списком сверху вниз ), chips ( выводятся в wrap стиле в виде плашек( badges ) / облачков( pills ) )

		config.uniqueValue ??= true; // Разрешать или нет повторяющиеся значения в списке


		if( config?.datasetArea?.list )  this.datasetArea.list = config.datasetArea.list;

		if( config?.datasetArea?.item )  this.datasetArea.item = config.datasetArea.item;


		this.renderMultipleList();

		this.subscribeEventHandlers();

		this.control.setValue( '', true );

		//console.log( `[ InputMultipleValuesModifier ]: constructor( config, control )` );

    }

	getContainer(){

		if( this.container ) return this.container;

		let datasetAreaList = this.datasetArea.list;


		this.container = this.control.nodes.body.querySelector( `[data-area="${datasetAreaList}"]` );

		if( this.container ) return this.container;


		this.container = controlCore.buildControlArea( datasetAreaList, 'div' );

		if( this.config.layout !== 'stacked' ){

			this.container.dataset.layout = this.config.layout;

		}

		this.control.nodes.body.append( this.container );


		return this.container;

	}


    subscribeEventHandlers(){

		//console.log( '[ InputMultipleValuesModifier::Подписка на события EventHandlers ]', { this_: this } );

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

			//console.log( [ `[InputMultipleValuesModifier] control.input-activate-editing.${this.name}` ], { container, ctx } );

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

			let { finalValue }  = ctx.originalEvent.detail;


			detail.initialValue = '';

			this.addItemList( finalValue );


			detail.finalValue = this.dataValues;


			// <<-+ 2026-12-09

			//-- this.control.setValue( '', true );

			core.queueMacrotask( () => {

				this.control.setValue( '', true );

			});

			// -+>> 2026-12-09


			//console.log( [ `[InputMultipleValuesModifier] control.data-changing.${this.control.prop.name}` ], { container, ctx } );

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

			console.log( [ `[InputMultipleValuesModifier] control.input-validate.${scopeNameClass}` ], "!!НЕОТДЕБАЖИНО", { container, ctx } );

		}, this, scopeNameClass );

	}


	async renderMultipleList(){

		let multipleListNode = this.getContainer();

		multipleListNode.replaceChildren();


		let { control, dataValues } = this;

		if( core.isEmpty( dataValues ) ) return;


		dataValues.forEach( value => {

			let { itemNode } = this.buildMultipleItem( value );

			multipleListNode.append( itemNode );

		});

	}

	buildMultipleItem( value ){

		let itemNode = controlCore.buildControlArea( this.datasetArea.item, 'div' );

		let { labelNode } = this.updateItemNode( itemNode, value );

		return { itemNode, labelNode };

	}

	updateMultipleItem( value ){

		if( !this.config.uniqueValue ) return false;


		let { dataValues } = this;

		let index = dataValues.findIndex( s => this.itemsEqual( value, s ) );

		if( index !== -1 ){

			dataValues[ index ] = value;

			let container = this.getContainer();

			let itemNode = container.children[ index ];

			if( itemNode ){

				this.updateItemNode( itemNode, value );

				return true;

			}

		}

		return false;

	}


	addItemList( value ){

		if( this.updateMultipleItem( value ) ) return;


		this.dataValues.push( value );


		let multipleListNode = this.getContainer();

		let { itemNode } = this.buildMultipleItem( value );

		multipleListNode.append( itemNode );

	}

	removeItemListByValue( value ){

		core.forEachReverse( this.getContainer().children, ( itemNode ) => {

			let context = bobber.nodeContexter.get( itemNode ) ?? {};

			if( this.itemsEqual( value, context.value ) ){

				this.destroyItemNode( itemNode );

			};

		});


		let { dataValues } = this;

		core.forEachReverse( dataValues, ( currentValue, index ) => {

			if( this.itemsEqual( value, currentValue ) ){

				dataValues.splice( index, 1 );

			}

		});

	}

	removeItemDataListByIndex( index ){

		if( index < 0 ) return;


		let dataValues = this.dataValues;

		let [ value ] = dataValues.splice( index, 1 );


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


				let { dataValues }  = this;


				let [ value ] = dataValues.splice( startIndex, 1 );

				dataValues.splice( stopIndex, 0, value );


				let { control } = this;

				let detail = { control, name: control.prop.name, finalValue: dataValues, displayValue: '', initialValue: '' };

				EventHandlers.emit( control.container, 'data-changed', detail );

			}, { signal } );

		}

	}


	get dataValues(){

		return this.getMultiValueListByPath( this.control.prop.pathData );

	}


	itemsEqual( a, b ){ // Сравнивает два элемента

		return String( a ?? '' ).toLowerCase() === String( b ?? '' ).toLowerCase();

	}



	getMultiValueListByPath( path ){ // Возвращает значение по переданному пути, преобразуя его в массив, если это необходимо

		if( !path ) return undefined;

		let { prop, opts } = this.control;

		let list = valueByPath.get( opts, path, undefined );

		if ( !core.isArray( list ) ) {

            list = list ? [ list ] : [];

			valueByPath.set( opts, path, list );

        }

		return list;

	}


	updateItemNode( itemNode, value ){

		itemNode.replaceChildren();

		let labelNode = document.createElement( 'label' );

		labelNode.textContent = this.control.getDisplayValue( value );

		itemNode.append( labelNode );

		itemNode.append( controlCore.buildControlButton( { role: 'move', icon: "bi-grip-vertical" }, this ) );
		itemNode.append( controlCore.buildControlButton( { role: 'clear', icon: "bi-x" }, this ) );

		bobber.nodeContexter.set( itemNode, { instance: this, value} );

		return { labelNode };

	}

	destroyItemNode( itemNode ){

		if( !itemNode ) return;

		bobber.nodeContexter.delete( itemNode );

		itemNode.remove();

	}

	closestItemNode( node ){

		return node.closest( `[data-area="${this.datasetArea.item}"]` );

	}


}


bobber.modifiers.register( 'inputMultipleValues', InputMultipleValuesModifier );

//console.log( '[ Input:MultipleValuesModifier:: Инициализация модуля ]' );

export default InputMultipleValuesModifier;
