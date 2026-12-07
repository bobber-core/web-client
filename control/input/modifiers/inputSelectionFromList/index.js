
// import '/lib/bobber/control/input/modifiers/inputSelectionFromList/index.js';


import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseModifier } from '/lib/bobber/control/atoms/baseModifier/index.js';

import { SelectionPopover } from '/lib/bobber/control/selectionPopover/index.js';

import { sanitizerHtml } from '/lib/bobber/utils/sanitizerHtml.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'Input:SelectionFromListModifier';

class InputSelectionFromListModifier extends BaseModifier{

	sourceProvider = null;

	selectionPopover = null;

	datasetArea = {
		list: 'selection-list',
		item: 'selection-item'
	};

	listItemTemplate = `<a title="[itemPresent]">[searchItemPresent]</a>`;

	#activeItem = null;

	constructor( config, control, sequenceNumber ){

		super( config, control, sequenceNumber );


		if( config?.datasetArea?.list )  this.datasetArea.list = config.datasetArea.list;

		if( config?.datasetArea?.item )  this.datasetArea.item = config.datasetArea.item;

		config.showUponActivation ??= true; // Показывать список выбора при активации контрола
		config.restrictValuesToList ??= false; // Только значения из списка // При заполнении контрола доступна установка только значений из списка
		config.showNotFoundMessage ??= config.restrictValuesToList; // Выводить в списке сообщение "Ничего не найдено", когда элементы не найдены

		// this.extendControlContainer(); //-- 2026-11-30

		this.selectionPopover = new SelectionPopover();

		this.attachSourceProviderStrategies();

		// this.subscribeEventHandlers(); //-- 2026-11-30

		control.wait.controlReady.callWhenReady( () => {

			this.extendControlContainer();

			this.subscribeEventHandlers();

		});	

    }

	extendControlContainer(){ // Расширяем контейнер

		let { control } = this;

		// Добавляем кнопку выбора из списка

		let listButtonNode = controlCore.buildControlButton( { icon: 'glyphicon-chevron-down', role: 'list' }, control );

		control.nodes.fieldGroup.append( listButtonNode );

	}

    attachSourceProviderStrategies(){

		this.control.initStrategy( 'sourceProviders', this.config.sourceProvider, instance => {

			this.sourceProvider = instance;

			this.control.wait.sourceProvider?.doneOne();

		});

    }


    subscribeEventHandlers(){

		//console.log( '[ InputSelectionFromListModifier::Подписка на события EventHandlers ]', { this_: this } );

		let handlers = this.control.eventHandlers;

		handlers.area( this.datasetArea.item, 'click', async ( area, ctx ) => {

			let context = bobber.nodeContexter.get( area ) ?? {};
			
			if( context.instance !== this ) return;


			let itemType = area.getAttribute( 'data-area-type' );

			if ( itemType === 'info' ) return;


			if( itemType === 'value' ){

				this.selectItem( context.item );

			}

			else if( itemType === 'more' ){

				let expandedList = await this.moreSourceList();

				let searchStr = this.control.nodes.input?.value ?? '';

				this.appendSelectionList( expandedList, searchStr );

				this.control.nodes.input?.focus();

				area?.remove();

				return;

			}

		}, this, scopeNameClass );

		handlers.button( 'list', 'click', async ( button, ctx ) => {

			if( bobber.elementInstances.get( button ) !== this.control ) return;

			this.control.focus();

			core.queueMacrotask( () => {

				if( this.selectionPopover.isOpen() ) return;

				if( this.selectionPopover.container ){

					this.selectionPopover.show?.();

				} else {

					this.activateSelectionList();

				}

			});

			//console.log( [ `control.click.${this.control.prop.name}.list` ], { button, ctx } );

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'control-modifiers-ready', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			await this.control.addModifier({
				name: 'inputVirtualKeyboard',
				path: '/lib/bobber/control/input/'
			});

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-activate-editing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( this.config.showUponActivation ){

				if( ctx.originalEvent.detail.reason !== 'programmatic' ){

					this.activateSelectionList();

				}

			}

			//console.log( [ `[InputSelectionFromListModifier] control.input-activate-editing.${this.name}` ], { container, ctx } );

        }, this, scopeNameClass );

		/* ----- 2026-11-25 это заменено ниже, при добавлении валидации в инпуте логика изменилась, но это надо ДЕБАЖИТЬ, оставлено для анализа возможных багов
		handlers.control( `${this.name}`, 'input-deactivate-editing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			//console.log( [ `control.input-deactivate-editing.${scopeNameClass}` ], { container, ctx } );


			let { control, reason } = ctx.originalEvent.detail;

			let { input } = control.nodes;


			if( reason === 'pressEscape' ){

				control?.setValueRef?.( control?.dataValueRef ?? {} );

			}

			else if( reason === 'selectItem' ){

				//let value = this.sourceProvider.getItemValue( this.#activeItem );

				//console.log( '[ selectItem ]',  { value, activeItem: this.#activeItem });

				//control.setValue( value );

				//control.setValueRef( this.#activeItem );

			}

			else if( [ "pressEnter", "outFocus" ].includes( reason ) ){

				if(  this.config.restrictValuesToList && input?.value ){

					let { controlLosesFocus } = this.control.wait;

					controlLosesFocus.incOne();

					let finalValue = null;

					if( this.#activeItem ){

						finalValue = this.sourceProvider.getItemValue( this.#activeItem );

					} else {

						finalValue = await this.sourceProvider.findExactMatchValue( input.value ) 

					}

					if( finalValue ){

						control.setValue( finalValue );

						controlLosesFocus.doneOne();

					} else {

						ctx.stop();

						input?.focus?.();

						controlLosesFocus.doneOne();

						return;

					}

				}

			}


			this.removeSelectionPopover();

			this.#activeItem = null;

        }, this, scopeNameClass );
		
		*/

		handlers.control( `${this.name}`, 'input-deactivate-editing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			let { control, reason } = ctx.originalEvent.detail;

			if( reason === 'pressEscape' ){

				control?.setValueRef?.( control?.dataValueRef ?? {} );

			}

			this.removeSelectionPopover();

			this.#activeItem = null;

        }, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-editing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( !this.sourceProvider ) return;

			this.#activeItem = null;

			let searchStr = ctx.originalEvent?.target?.value ?? '';

			let filteredList = await this.fetchSourceList( searchStr );

			this.renderSelectionList( filteredList, searchStr );

			//console.log( [ `control.input-editing.${this.name}` ], { container, ctx } );

        }, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-navigate', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			let { container: selectionList } = this.selectionPopover;

			if( !selectionList ) return;



			let items = Array.from( selectionList.querySelectorAll( `[data-area-type=value]` ) );

			if( items.length === 0 ){

				this.setItem( null );

				return;

			}


			let trend = ctx.originalEvent.detail.trend; // 1 (вниз) или -1 (вверх)

			let activeIndex = items.findIndex( item => item.classList.contains( 'selected' ) );

			if( activeIndex !== -1 ) items[activeIndex].classList.remove( 'selected' );

			let nextIndex = activeIndex + trend;

			if( activeIndex === -1 ){

				nextIndex = ( trend === 1 ) ? 0 : items.length - 1;

			}

			else if( nextIndex < 0 || nextIndex >= items.length ){

				this.setItem( null ); // Вышли за пределы списка

				return;

			}

			let selectedItem = items[ nextIndex ];


			let { item } = bobber.nodeContexter.get( selectedItem ) ?? {};

			if( !item ){

				this.setItem( null ); // Без контекста пропускаем

				return;

			}


			selectedItem.classList.add( 'selected' );

			selectedItem.scrollIntoView( { block: 'nearest' } );


			this.setItem( item );


			console.log( [ `control.input-navigate.${this.name}` ], { nextIndex } );


		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-validate', async( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( ctx.originalEvent.detail.reason === 'pressEscape' ) return;

			if( !this.control.isModified() ) return; // Если пользователь не менял значение в поле — оно уже валидно

			let { detail } = ctx.originalEvent;

			if( this.config.restrictValuesToList && detail.value ){

				let finalValue = null;

				// Если элемент выбран из списка — фиксируем и пропускаем
				if( this.#activeItem ){

					finalValue = this.sourceProvider.getItemValue( this.#activeItem );

				} else {

					if( !this.control.isEditing() ) return; // <-- Вне редактирования текст из списка проверять нечего

					finalValue = await this.sourceProvider.findExactMatchValue( detail.value );

				}

				if( finalValue ){

					this.control.setValue( finalValue );

				} else {

					detail.preventStandard( 'Выберите значение из списка' );

					ctx.stop();

				}

			};

			//console.log( [ `control.input-validate.${scopeNameClass}` ], { container, ctx } );

		}, this, scopeNameClass );


	}


    selectItem( item ){ // Выбор элемента и окончание редактирования

		if( !item ) return;

		this.setItem( item );

		this.control.deactivateEditing( { reason: 'selectItem', item } );

    }

	setItem( item ){ // Устанавливает текущий элемент

		this.#activeItem = item;

		let value = item ? this.sourceProvider.getItemValue( this.#activeItem ) : '';


		this.control.setValue( value, true );

		this.control?.setValueRef?.( item );

	}


	switchOpts( newOpts, withDependencies, applyCallbacks ){

		this.sourceProvider?.switchOpts?.( newOpts, withDependencies, applyCallbacks );

	}


	async activateSelectionList(){

		let filteredList = await this.fetchSourceList();

		this.renderSelectionList( filteredList, this.control.displayValue );

	}

	async fetchSourceList( searchStr = '' ){

        return await this.sourceProvider?.fetch?.( searchStr );

	}

	async moreSourceList(){

        return await this.sourceProvider?.moreFetch?.();

	}



	renderSelectionList( filteredList = [], present = ''){

		let selectionPopoverNode = this.selectionPopover.getContainer( this.control.nodes.fieldGroup );


		selectionPopoverNode.replaceChildren();

		let selectionListNode = controlCore.buildControlArea( this.datasetArea.list, 'div' );


        if( filteredList?.length === 0 ){

			if( !this.config.showNotFoundMessage ) return;

			this.appendNotFoundItem( selectionListNode );

        } else {

			this.appendSelectionItems( selectionListNode, filteredList, present );

        }

		selectionPopoverNode.append( selectionListNode );

	}

	appendSelectionList( filteredList, present = '' ){

		if( !filteredList || filteredList.length === 0 ) return;

		let selectionPopoverNode = this.selectionPopover.getContainer( this.control.nodes.fieldGroup );

		let selectionListNode = selectionPopoverNode.querySelector( `[data-area="${this.datasetArea.list}"]` );

		this.appendSelectionItems( selectionListNode, filteredList, present );
		
	}

	appendSelectionItems( selectionListNode, filteredList, present ){

		if( !selectionListNode ) return;

		//present = present.trim().replace( / /g, '.+' ); // -- 2026-10-20 Не подсвечивал строки в которых были пробелы

		present = present.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );

		filteredList.forEach( item => {

			let itemPresent = this.sourceProvider.getItemPresent( item );

			let templateParam = {
				itemPresent: itemPresent,
				searchItemPresent: present ? itemPresent.replace( new RegExp( present, 'ig'), '<strong>$&</strong>') : itemPresent
			};

			if( core.isObject( item ) ) Object.assign( templateParam, item );

			let htmlContent = fjs.modules.control.fill_parametrs_template( this.listItemTemplate, templateParam );


			let itemNode = document.createElement( 'div' );

			itemNode.dataset.area = this.datasetArea.item;

			itemNode.setAttribute( 'data-area-type', 'value' );

			// <<++ 2026-10-16
			// Нужно потестить производительность на маленьких списках
			//itemNode.innerHTML = htmlContent;
			itemNode.innerHTML = sanitizerHtml( htmlContent );
			// ++>> 2026-10-16


			bobber.nodeContexter.set( itemNode, { instance: this, item } );

			selectionListNode.append( itemNode );

		});


		this.appendMoreItem( selectionListNode );

	}

	appendNotFoundItem( selectionListNode ){

		let itemNode = document.createElement( 'div' );

		itemNode.dataset.area = this.datasetArea.item;

		itemNode.setAttribute( 'data-area-type', 'info' );

		itemNode.textContent = 'Ничего не найдено';

		selectionListNode.append( itemNode );

	}

	appendMoreItem( selectionListNode ){

		if( !this.sourceProvider.hasMoreItems() ) return;


		let itemNode = document.createElement( 'div' );

		itemNode.dataset.area = this.datasetArea.item;

		itemNode.setAttribute( 'data-area-type', 'more' ); // Специальный тип для клика

		itemNode.textContent = 'eщё...';


		bobber.nodeContexter.set( itemNode, { instance: this } );

		selectionListNode.append( itemNode );

	}


	removeSelectionPopover(){

		this.selectionPopover.removeContainer();

		this.sourceProvider.clearCache();

	}


	disconnect(){

		this.removeSelectionPopover();

	}

}


bobber.modifiers.register( 'inputSelectionFromList', InputSelectionFromListModifier );


console.log( '[ InputSelectionFromListModifier:: Инициализация модуля ]' );

export default InputSelectionFromListModifier;
