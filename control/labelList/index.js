// import { LabelList } from '/lib/bobber/control/labelList/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { Toolbar } from '/lib/bobber/control/atoms/toolbar/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'LabelList';

class LabelList extends BaseControl {

	nodes = {
		legend: null,
		body: null,
		toolbar: null,
		list: null
	};

	toolbarInstance = null;

	items = [];

	presets = [];

	#value = null;

	constructor( prop, opts, parent ){

		super( prop, opts, parent );

		this.wait.controlReady.incOne();

		if( 'path_data' in prop ) prop.pathData ??= prop.path_data;
		if( 'path_ref' in prop ) prop.pathRef ??= prop.path_ref;
		if( 'path_list' in prop ) prop.pathList ??= prop.path_list;
		if( 'control_type' in prop ) prop.controlType ??= prop.control_type;
		if( 'value_in_list' in prop ) prop.valueInList ??= prop.value_in_list;
		if( 'title_in_list' in prop ) prop.titleInList ??= prop.title_in_list;
		if( 'readonly' in prop ) prop.readOnly ??= prop.readonly;

		prop.controlType ??= 'checkbox'; // 'checkbox' | 'radio'
		prop.dataAs ??= 'value'; // 'value' | 'title'
		prop.valueInList ??= 'id';
		prop.titleInList ??= 'title';
		prop.countInList ??= 'count';
		prop.pathData ??= prop.name;
		prop.pathRef ??= `${prop.pathData}Ref`;
		prop.layout ??= 'stacked'; // 'stacked' | 'inline' | 'adaptive'
		prop.columns ??= 'auto'; // 'auto' | number
		prop.readOnly ??= false;
		prop.showLegend ??= Boolean( prop?.title );

		controlCore.registerTwilightProp( 'instanceControl', prop, this );

	}

	#resolveSourceList()
	{

		let { prop, opts } = this;

		if( core.isArray( prop.list ) ) return prop.list;

		if( prop.pathList ){

			let list = valueByPath.get( opts, prop.pathList, [] );

			return core.isArray( list ) ? list : [];

		}

		return [];

	}

	#normalizeItems()
	{

		let { prop } = this;

		let rawList = this.#resolveSourceList();

		let isObjectList = false;

		let presetMap = new Map();

		this.items = rawList.map( ( raw, index ) => {

			let isObj = core.isObject( raw );

			if( isObj ) isObjectList = true;

			let value = isObj ? raw[ prop.valueInList ] : raw;

			let title = isObj ? ( raw[ prop.titleInList ] ?? value ) : raw;

			let count = isObj ? raw[ prop.countInList ] : undefined;

			let disabled = isObj ? Boolean( raw.disabled ) : false;

			let presetKey = ( isObj && prop.presetPath )
				? valueByPath.get( raw, prop.presetPath, undefined )
				: undefined;

			let key = String( value ?? index );

			let item = {
				key,
				value,
				title: String( title ?? '' ),
				count,
				disabled,
				presetKey: core.isNil( presetKey ) ? null : String( presetKey ),
				raw: isObj ? raw : { [ prop.valueInList ]: value, [ prop.titleInList ]: title },
				node: null
			};

			item.dataValue = prop.dataAs === 'title' ? item.title : item.value;

			if( item.presetKey !== null ){

				if( !presetMap.has( item.presetKey ) ){

					presetMap.set( item.presetKey, {
						key: item.presetKey,
						title: item.presetKey,
						items: []
					} );

				}

				presetMap.get( item.presetKey ).items.push( item );

			}

			return item;

		} );

		this.isObjectList = isObjectList;

		this.presets = Array.from( presetMap.values() );

	}

	#buildToolbarConfig()
	{

		let { prop } = this;

		let items = {};

		let hasItems = false;

		let hasPresets = this.presets.length > 0 && prop.controlType === 'checkbox';

		if( hasPresets ){

			for( let preset of this.presets ){

				items[ `preset_${preset.key}` ] = {
					type: 'button',
					role: 'preset-item',
					mode: preset.key,
					title: preset.title,
					placement: 'auto'
				};

				hasItems = true;

			}

		}

		if( core.isObject( prop.actions ) && prop.controlType === 'checkbox' ){

			if( hasPresets ){

				items.divider = true;

			}

			if( prop.actions.selectAll ){

				items.selectAll = {
					type: 'button',
					role: 'select-all',
					icon: 'bi-check2-all',
					title: 'Выделить всё',
					layout: 'icon',
					placement: 'auto'
				};

				hasItems = true;

			}

			if( prop.actions.clearAll ){

				items.clearAll = {
					type: 'button',
					role: 'clear-all',
					icon: 'bi-x-lg',
					title: 'Снять всё',
					layout: 'icon',
					placement: 'auto'
				};

				hasItems = true;

			}

			if( prop.actions.invert ){

				items.invert = {
					type: 'button',
					role: 'invert-all',
					icon: 'bi-arrow-repeat',
					title: 'Инвертировать',
					layout: 'icon',
					placement: 'menu'
				};

				hasItems = true;

			}

		}

		if( core.isObject( prop.toolbar ) ){

			return {
				persist: false,
				...prop.toolbar,
				items: {
					...items,
					...( prop.toolbar.items ?? {} )
				}
			};

		}

		return hasItems ? { persist: false, items } : null;

	}

	buildContainerNodes(){

		if( this.container ) return this.container;

		let { prop, nodes } = this;

		this.#normalizeItems();

		let container = this.container = controlCore.buildControlContainer( prop, 'div', this );

		container.dataset.controlType = prop.controlType;

		container.setAttribute( 'data-layout', prop.layout );

		if( prop.className ){

			container.classList.add( ...prop.className.trim().split( /\s+/ ) );

		}

		if( prop.readOnly ){

			container.setAttribute( 'readonly', '' );

		}

		if( prop.showLegend && prop.title ){

			let legendNode = nodes.legend = controlCore.buildControlArea( 'legend', 'div', this );

			let labelNode = document.createElement( 'label' );

			labelNode.textContent = `${prop.title}:`;

			legendNode.append( labelNode );

			container.append( legendNode );

		}

		let bodyNode = nodes.body = controlCore.buildControlArea( 'body', 'div', this );

		let toolbarConfig = this.#buildToolbarConfig();

		if( toolbarConfig && !prop.readOnly ){

			this.toolbarInstance = new Toolbar( this, toolbarConfig );

			let toolbarNode = nodes.toolbar = this.toolbarInstance.buildNode();

			if( toolbarNode ){

				bodyNode.append( toolbarNode );

			}

		}

		let listNode = nodes.list = controlCore.buildControlArea( 'list', 'div', this );

		listNode.dataset.columns = String( prop.columns );

		if( prop.columns !== 'auto' ){

			listNode.style.setProperty( '--label-list-columns', String( prop.columns ) );

		}

		if( prop.maxHeight ){

			listNode.style.maxHeight = core.isNumber( prop.maxHeight ) ? `${prop.maxHeight}px` : prop.maxHeight;

		}

		let iconOff = prop.controlType === 'radio' ? 'bi-circle' : 'bi-square';

		for( let item of this.items ){

			let btn = controlCore.buildControlButton( {
				role: 'label-item',
				icon: iconOff,
				title: item.title,
				badge: item.count
			}, this );

			btn.dataset.key = item.key;

			if( item.disabled ){

				btn.setAttribute( 'disabled', '' );

			}

			item.node = btn;

			listNode.append( btn );

		}

		bodyNode.append( listNode );

		container.append( bodyNode );

		this.#value = this.dataValue;

		this.syncDisplayValue();

		return container;

	}

	getContainer(){

		let container = this.buildContainerNodes();

		this.subscribeEventHandlers();

		this.initModifiers();

		this.wait.controlReady.doneOne();

		return container;

	}
	
	subscribeEventHandlers(){

		let { prop, container } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		let isOwnButton = ( btn ) => {

			return !prop.readOnly && btn.closest( '[data-control][data-type="bobber.labelList"]' ) === container;

		};

		handlers.button( 'label-item', 'click', btn => {

			if( !isOwnButton( btn ) || btn.hasAttribute( 'disabled' ) ) return;

			let item = this.items.find( s => s.key === btn.dataset.key );

			if( item ) this.toggleItem( item, 'click' );

		}, this, scopeNameClass );

		handlers.button( 'preset-item', 'click', btn => {

			if( !isOwnButton( btn ) ) return;

			this.togglePreset( btn.dataset.mode, 'preset' );

		}, this, scopeNameClass );

		handlers.button( 'select-all', 'click', btn => {

			if( !isOwnButton( btn ) ) return;

			this.selectAll( 'action' );

		}, this, scopeNameClass );

		handlers.button( 'clear-all', 'click', btn => {

			if( !isOwnButton( btn ) ) return;

			this.clear( 'action' );

		}, this, scopeNameClass );

		handlers.button( 'invert-all', 'click', btn => {

			if( !isOwnButton( btn ) ) return;

			this.invertAll( 'action' );

		}, this, scopeNameClass );

	}

	#getSelectedSet( rawValue = this.value )
	{

		let arr = core.isArray( rawValue ) ? rawValue : ( core.isNil( rawValue ) || rawValue === '' ? [] : [ rawValue ] );

		return new Set( arr.map( v => String( v ) ) );

	}

	toggleItem( item, reason = 'programmatic' ){

		let { prop } = this;

		let selected = this.#getSelectedSet();

		let valKey = String( item.dataValue );

		if( prop.controlType === 'radio' ){

			let nextVal = selected.has( valKey ) ? '' : item.dataValue;

			this.commitValue( nextVal, reason );

		} else {

			if( selected.has( valKey ) ){

				selected.delete( valKey );

			} else {

				selected.add( valKey );

			}

			let nextArr = this.items
				.filter( s => selected.has( String( s.dataValue ) ) )
				.map( s => s.dataValue );

			this.commitValue( nextArr, reason );

		}

	}

	togglePreset( presetKey, reason = 'preset' ){

		let preset = this.presets.find( p => p.key === String( presetKey ) );

		if( !preset || this.prop.controlType !== 'checkbox' ) return;

		let enabledItems = preset.items.filter( s => !s.disabled );

		if( !enabledItems.length ) return;

		let selected = this.#getSelectedSet();

		let allSelected = enabledItems.every( s => selected.has( String( s.dataValue ) ) );

		for( let item of enabledItems ){

			let valKey = String( item.dataValue );

			if( allSelected ){

				selected.delete( valKey );

			} else {

				selected.add( valKey );

			}

		}

		let nextArr = this.items
			.filter( s => selected.has( String( s.dataValue ) ) )
			.map( s => s.dataValue );

		this.commitValue( nextArr, reason );

	}

	selectAll( reason = 'programmatic' ){

		if( this.prop.controlType !== 'checkbox' ) return;

		let selected = this.#getSelectedSet();

		for( let item of this.items ){

			if( !item.disabled ){

				selected.add( String( item.dataValue ) );

			}

		}

		let nextArr = this.items
			.filter( s => selected.has( String( s.dataValue ) ) )
			.map( s => s.dataValue );

		this.commitValue( nextArr, reason );

	}

	invertAll( reason = 'programmatic' ){

		if( this.prop.controlType !== 'checkbox' ) return;

		let selected = this.#getSelectedSet();

		for( let item of this.items ){

			if( item.disabled ) continue;

			let valKey = String( item.dataValue );

			if( selected.has( valKey ) ){

				selected.delete( valKey );

			} else {

				selected.add( valKey );

			}

		}

		let nextArr = this.items
			.filter( s => selected.has( String( s.dataValue ) ) )
			.map( s => s.dataValue );

		this.commitValue( nextArr, reason );

	}

	clear( reason = 'clear' ){

		if( this.prop.readOnly ) return;

		let emptyVal = this.prop.controlType === 'checkbox' ? [] : '';

		this.commitValue( emptyVal, reason );

	}

	commitValue( nextValue, reason = 'programmatic' ){

		let initialValue = this.value;

		this.setDataValue( nextValue, true );

		let detail = {
			control: this,
			name: this.prop.name,
			reason,
			finalValue: this.value,
			finalRef: this.dataValueRef,
			value: this.value,
			displayValue: this.displayValue,
			initialValue
		};

		EventHandlers.emit( this.container, 'data-changing', detail );

		core.queueMacrotask( () => {

			if( this.container ){

				EventHandlers.emit( this.container, 'data-changed', detail );

			}

		} );

	}

	setDataValue( value, syncDisplay = false ){

		let { prop, opts } = this;

		let normalized = prop.controlType === 'checkbox'
			? ( core.isArray( value ) ? value : ( core.isNil( value ) || value === '' ? [] : [ value ] ) )
			: ( core.isNil( value ) ? '' : value );

		valueByPath.set( opts, prop.pathData, normalized );

		if( this.isObjectList ){

			let selected = this.#getSelectedSet( normalized );

			let matchedRefs = this.items
				.filter( s => selected.has( String( s.dataValue ) ) )
				.map( s => ( {
					[ prop.valueInList ]: s.value,
					[ prop.titleInList ]: s.title
				} ) );

			if( prop.controlType === 'checkbox' ){

				valueByPath.set( opts, prop.pathRef, matchedRefs );

			} else if( matchedRefs[ 0 ] ){

				valueByPath.set( opts, prop.pathRef, matchedRefs[ 0 ] );

			} else {

				valueByPath.remove( opts, prop.pathRef );

			}

		}

		this.setValue( normalized, syncDisplay );

	}

	setValue( value, syncDisplay = false ){

		this.#value = value;

		if( syncDisplay ){

			this.syncDisplayValue();

		}

	}

	syncDisplayValue(){

		let { container, prop } = this;

		if( !container ) return;

		let selected = this.#getSelectedSet();

		let iconOn = prop.controlType === 'radio' ? 'bi-record-circle' : 'bi-check-square';

		let iconOff = prop.controlType === 'radio' ? 'bi-circle' : 'bi-square';

		for( let item of this.items ){

			if( !item.node ) continue;

			let active = selected.has( String( item.dataValue ) );

			item.node.classList.toggle( 'active', active );

			let iconNode = item.node.querySelector( ':scope > i' );

			if( iconNode ){

				iconNode.className = `bi ${active ? iconOn : iconOff}`;

			}

		}

		if( this.nodes.toolbar && this.presets.length > 0 ){

			for( let preset of this.presets ){

				let presetBtn = this.nodes.toolbar.querySelector( `button[data-role="preset-item"][data-mode="${CSS.escape( preset.key )}"]` );

				if( !presetBtn ) continue;

				let enabledItems = preset.items.filter( s => !s.disabled );

				let selectedCount = enabledItems.filter( s => selected.has( String( s.dataValue ) ) ).length;

				let isFull = enabledItems.length > 0 && selectedCount === enabledItems.length;

				let isPartial = selectedCount > 0 && selectedCount < enabledItems.length;

				presetBtn.classList.toggle( 'active', isFull );

				presetBtn.classList.toggle( 'is-partial', isPartial );

			}

		}

	}

	get dataValue(){

		let defaultVal = this.prop.controlType === 'checkbox' ? [] : '';

		let raw = valueByPath.get( this.opts, this.prop.pathData, defaultVal );

		if( this.prop.controlType === 'checkbox' ){

			return core.isArray( raw ) ? raw : ( core.isNil( raw ) || raw === '' ? [] : [ raw ] );

		}

		return core.isNil( raw ) ? '' : raw;

	}

	get dataValueRef(){

		return valueByPath.get( this.opts, this.prop.pathRef, undefined );

	}

	get value(){

		return core.isNil( this.#value ) ? this.dataValue : this.#value;

	}

	get displayValue(){

		let selected = this.#getSelectedSet();

		return this.items
			.filter( s => selected.has( String( s.dataValue ) ) )
			.map( s => s.title )
			.join( ', ' );

	}

	switchOpts( newOpts, withDependencies, applyCallbacks = [] ){

		let currentVal = structuredClone( this.dataValue );

		applyCallbacks.push( () => {

			this.setDataValue( currentVal, true );

		} );

		super.switchOpts( newOpts, withDependencies, applyCallbacks );

	}

	disconnect(){

		this.toolbarInstance?.disconnect?.();

		this.toolbarInstance = null;

		this.items = [];

		this.presets = [];

		super.disconnect?.();

	}

}


bobber.controls.register( 'bobber.labelList', LabelList );


console.log( '[ LabelList:: Инициализация модуля ]' );

export { LabelList };


/* Описание, Примеры, Examples

	=============================================================================
	СПЕЦИФИКАЦИЯ КОНТРОЛА ( bobber.labelList )
	=============================================================================
	Контрол выбора одного (radio) или нескольких (checkbox) значений из списка
	плашек/меток без отдельного режима редактирования. Поддерживает плоские
	массивы значений и массивы объектов/шортов, автоматические пресеты по
	presetPath, массовые действия (Выделить всё / Снять всё / Инвертировать)
	через атом Toolbar и ограничение высоты с многоколоночной раскладкой.

	Если не заданы presetPath, actions и toolbar, контрол рендерит лёгкий
	контейнер без командной панели.

	ОСНОВНЫЕ СВОЙСТВА PROP:
	- name: string						-> Имя контрола
	- type: 'bobber.labelList'			-> Тип контрола
	- title: string						-> Заголовок в легенде
	- controlType: 'checkbox' | 'radio'	-> Режим выбора (по умолчанию 'checkbox')
	- dataAs: 'value' | 'title'			-> Что сохранять в pathData (по умолчанию 'value')
	- list: Array						-> Встроенный массив значений или объектов
	- pathList: string					-> Путь к списку в opts (например, 'enums.years')
	- pathData: string					-> Путь к выбранным данным в opts (по умолчанию prop.name)
	- pathRef: string					-> Путь для записи шортов объектов (по умолчанию pathData + 'Ref')
	- valueInList: string				-> Ключ значения в объекте списка (по умолчанию 'id')
	- titleInList: string				-> Ключ подписи в объекте списка (по умолчанию 'title')
	- countInList: string				-> Ключ счётчика справа (по умолчанию 'count')
	- presetPath: string				-> Путь к ключу группы внутри элемента списка для авто-пресетов в Toolbar
	- actions: Object					-> Массовые кнопки в Toolbar: { selectAll: true, clearAll: true, invert: true }
	- toolbar: Object					-> Дополнительная конфигурация Toolbar
	- columns: 'auto' | number			-> Число колонок списка (по умолчанию 'auto')
	- maxHeight: number | string		-> Максимальная высота контейнера списка с прокруткой (например, 220 или '240px')
	- layout: string					-> Раскладка легенды: 'stacked' (по умолчанию) | 'inline' | 'adaptive'
	- showLegend: boolean				-> Выводить ли заголовок (по умолчанию Boolean( prop.title ))
	- readOnly: boolean					-> Только просмотр


	ПРИМЕР 1 ( Лёгкий фильтр по тегам из pathList без тулбара ):
	tagsFilter: {
		name: 'tagsFilter',
		type: 'bobber.labelList',
		title: 'Теги',
		pathList: 'enums.tags',
		pathData: 'data.tags',
		columns: 3
	}

	ПРИМЕР 2 ( Выбор годов по pathList с авто-пресетами десятилетий, счётчиками и maxHeight ):
	yearsFilter: {
		name: 'yearsFilter',
		type: 'bobber.labelList',
		title: 'По годам',
		pathList: 'enums.years',
		pathData: 'data.years',
		presetPath: 'decade',
		actions: {
			selectAll: true,
			clearAll: true,
			invert: true
		},
		maxHeight: 220
	}

	ПРИМЕР 3 ( Одиночный выбор radio из встроенного плоского списка ):
	sortOrder: {
		name: 'sortOrder',
		type: 'bobber.labelList',
		title: 'Сортировка',
		controlType: 'radio',
		list: [ 'По дате', 'По рейтингу', 'По названию' ],
		pathData: 'data.sortOrder',
		columns: 1
	}

*/


