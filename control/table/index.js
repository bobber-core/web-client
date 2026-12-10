// import { Table } from '/lib/bobber/control/table/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import pointerHelper from '/lib/bobber/utils/pointerHelper/index.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'Table';


function normalizeColumn( key, rawCol ){

	let col = { ...rawCol };

	col.name ??= key;
	col.type ??= 'bobber.input';
	col.title ??= '';

	if( 'path_data' in col ) col.pathData ??= col.path_data;
	if( 'autoincrement' in col ) col.autoIncrement ??= col.autoincrement;
	if( 'readonly' in col ) col.readOnly ??= col.readonly;
	if( 'value_type' in col ) col.controlType ??= col.value_type;
	if( 'class' in col ) col.className ??= col.class;

	col.pathData ??= col.name;
	col.autoIncrement ??= false;
	col.readOnly ??= false;

	return col;

}

function resolveRowPath( path ){

	if( !path ) return 'data';
	if( path.startsWith( 'data.' ) || path.startsWith( 'enums.' ) ) return path;

	return `data.${path}`;

}



class Table extends BaseControl {

	nodes = {
		legend: null,
		body: null,
		table: null,
		thead: null,
		tbody: null
	};

	columns = [];

	rowMap = new WeakMap();

	activeCell = null;

	activeCellControl = null;

	activeRow = null;

	actionMode = '';

	constructor( prop, opts, parent ){

		super( prop, opts, parent );

		this.wait.controlReady.incOne();

		if( 'path_data' in prop ) prop.pathData ??= prop.path_data;
		if( 'readonly' in prop ) prop.readOnly ??= prop.readonly;

		prop.layout ??= 'stacked';
		prop.readOnly ??= false;
		prop.showLegend ??= true;
		prop.pathData ??= prop.name;
		prop.emptyText ??= 'Добавьте строки в таблицу';
		prop.toolbar ??= {
			add: !prop.readOnly,
			move: !prop.readOnly,
			delete: !prop.readOnly
		};

		this.columns = this.#parseColumns( prop.columns );

		controlCore.registerTwilightProp( 'instanceControl', prop, this );

	}

	#parseColumns( rawColumns )
	{

		if( Array.isArray( rawColumns ) ){

			return rawColumns.map( ( col, idx ) => normalizeColumn( col.name ?? `col_${idx}`, col ) );

		}

		if( core.isObject( rawColumns ) ){

			return Object.entries( rawColumns ).map( ( [ key, col ] ) => normalizeColumn( key, col ) );

		}

		return [];

	}

	buildRowOpts( rowData ){

		let rowOpts = Object.create( this.opts ?? {} );

		rowOpts.data = rowData;
		rowOpts.rootData = this.opts?.data;

		return rowOpts;

	}

	buildCellControlProp( column ){

		let cellProp = {
			...column,
			showLegend: false,
			layout: 'stacked',
			buttons: column.buttons ?? { clear: false },
			pathData: resolveRowPath( column.pathData )
		};

		if( this.prop.readOnly ){

			cellProp.readOnly = true;

		}

		return cellProp;

	}

	async warmupColumns(){

		let baseOpts = Object.create( this.opts ?? {} );

		baseOpts.data = {};

		await Promise.all(

			this.columns.map( async col => {

				if( col.autoIncrement || !col.type ) return;

				await bobber.controls.importPromise( col.type );
				let ControlClass = bobber.controls.get( col.type );
				if( !ControlClass ) return;

				let tempCtrl = new ControlClass( this.buildCellControlProp( col ), baseOpts, this );

				try {

					await tempCtrl.warmup?.();

				} finally {

					tempCtrl.disconnect?.();

				}

			})

		);

	}
	
	buildContainerNodes(){

		if( this.container ) return this.container;

		let { prop, nodes } = this;

		let container = this.container = controlCore.buildControlContainer( prop, 'div', this );

		if( prop.className ) container.classList.add( prop.className );
		if( prop.layout ) container.setAttribute( 'data-layout', prop.layout );
		if( prop.readOnly ) container.setAttribute( 'readonly', '' );

		if( prop.showLegend ){

			let legend = nodes.legend = controlCore.buildControlArea( 'legend', 'div' );

			let left = controlCore.buildControlArea( 'legend-left', 'div' );
			if( prop.title ){

				let label = document.createElement( 'label' );
				label.textContent = `${prop.title}:`;
				left.append( label );

			}

			if( prop.toolbar?.add && !prop.readOnly ){

				let addBtn = controlCore.buildControlButton( { role: 'add', icon: 'glyphicon-plus', text: ' Добавить' }, this );
				addBtn.className = 'btn btn-link';
				left.append( addBtn );

			}

			let right = controlCore.buildControlArea( 'legend-right', 'div' );

			if( prop.toolbar?.move && !prop.readOnly ){

				let moveBtn = controlCore.buildControlButton( { role: 'toggle-move', icon: 'glyphicon-sort' }, this );
				moveBtn.className = 'btn btn-icon';
				moveBtn.title = 'Переместить строки';
				right.append( moveBtn );

			}

			if( prop.toolbar?.delete && !prop.readOnly ){

				let delBtn = controlCore.buildControlButton( { role: 'toggle-delete', icon: 'glyphicon-trash' }, this );
				delBtn.className = 'btn btn-icon';
				delBtn.title = 'Удалить строки';
				right.append( delBtn );

			}

			legend.append( left, right );
			container.append( legend );

		}

		let body = nodes.body = controlCore.buildControlArea( 'body', 'div' );
		let table = nodes.table = controlCore.buildControlArea( 'table', 'div' );
		let thead = nodes.thead = controlCore.buildControlArea( 'thead', 'div' );
		let tbody = nodes.tbody = controlCore.buildControlArea( 'tbody', 'div' );

		tbody.dataset.emptyText = prop.emptyText;

		table.append( thead, tbody );
		body.append( table );
		container.append( body );

		this.renderHeader();
		this.renderRows();

		return container;

	}

	getContainer(){

		let container = this.buildContainerNodes();

		this.subscribeEventHandlers();

		this.wait.runTrack( [ 'controlBusy', 'controlReady' ], async () => {

			await this.warmupColumns();

			this.syncAllRowsDisplay();

		});

		this.wait.controlReady.doneOne();

		return container;

	}

	renderHeader(){

		let { thead } = this.nodes;
		if( !thead ) return;

		thead.replaceChildren();

		let tr = controlCore.buildControlArea( 'tr', 'div' );

		for( let col of this.columns ){

			let th = controlCore.buildControlArea( 'th', 'div' );
			th.dataset.column = col.name;
			if( col.className ) th.classList.add( ...col.className.split( /\s+/ ) );
			th.textContent = col.title;
			tr.append( th );

		}

		if( this.actionMode ){

			let actionTh = controlCore.buildControlArea( 'th', 'div' );
			actionTh.classList.add( 'is-action-cell' );
			tr.append( actionTh );

		}

		thead.append( tr );

	}

	renderRows(){

		let { tbody } = this.nodes;
		if( !tbody ) return;

		tbody.replaceChildren();

		let rows = this.dataValue;

		rows.forEach( ( rowData, rowIndex ) => {

			let tr = this.buildRowNode( rowData, rowIndex );
			tbody.append( tr );

		});

	}

	buildRowNode( rowData, rowIndex ){

		let tr = controlCore.buildControlArea( 'tr', 'div' );

		this.rowMap.set( tr, rowData );

		for( let col of this.columns ){

			let td = this.buildCellNode( col, rowData, rowIndex );

			tr.append( td );

		}

		if( this.actionMode ){

			tr.append( this.buildActionCellNode() );

		}

		return tr;

	}

	buildCellNode( col, rowData, rowIndex ){

		let td = controlCore.buildControlArea( 'td', 'div' );
		td.dataset.column = col.name;

		if( col.className ) td.classList.add( ...col.className.split( /\s+/ ) );
		if( this.prop.readOnly || col.readOnly || col.autoIncrement ) td.setAttribute( 'readonly', '' );

		let label = document.createElement( 'label' );
		if( col.controlType ) label.dataset.type = col.controlType;

		if( col.autoIncrement ){

			let num = rowIndex + 1;
			rowData[ col.name ] = num;
			label.textContent = String( num );

		} else {

			label.textContent = this.getFastCellDisplay( col, rowData );
			this.resolveAsyncCellDisplay( col, rowData, label );

		}

		td.append( label );

		return td;

	}

	buildActionCellNode(){

		let td = controlCore.buildControlArea( 'td', 'div' );
		td.classList.add( 'is-action-cell' );

		if( this.actionMode === 'move' ){

			let btn = controlCore.buildControlButton( { role: 'move', icon: 'bi-grip-vertical' }, this );
			btn.title = 'Переместить';
			td.append( btn );

		} else if( this.actionMode === 'delete' ){

			let btn = controlCore.buildControlButton( { role: 'delete', icon: 'bi-x' }, this );
			btn.title = 'Удалить';
			td.append( btn );

		}

		return td;

	}

	getFastCellDisplay( col, rowData ){

		let ref = rowData?.[ `${col.name}_ref` ];
		if( core.isObject( ref ) && core.isFilled( ref.title ) ){

			return String( ref.title );

		}

		let val = valueByPath.get( rowData, col.pathData, '' );

		return core.isNil( val ) ? '' : String( val );

	}

	async resolveAsyncCellDisplay( col, rowData, labelNode ){

		if( col.autoIncrement || !col.type ) return;
		if( col.type === 'bobber.input' && !col.pathEntityList && !col.entityList && !col.sourceProvider ) return;

		await bobber.controls.importPromise( col.type );
		let ControlClass = bobber.controls.get( col.type );
		if( !ControlClass ) return;

		let rowOpts = this.buildRowOpts( rowData );
		let tempCtrl = new ControlClass( this.buildCellControlProp( col ), rowOpts, this );

		try {

			await tempCtrl.warmup?.();
			if( labelNode?.isConnected ){

				labelNode.textContent = tempCtrl.displayValue ?? '';

			}

		} finally {

			tempCtrl.disconnect?.();

		}

	}

	syncAllRowsDisplay(){

		let rows = this.dataValue;
		let trList = Array.from( this.nodes.tbody?.children ?? [] );

		trList.forEach( ( tr, rowIndex ) => {

			let rowData = this.rowMap.get( tr ) ?? rows[ rowIndex ];
			if( !rowData ) return;

			for( let col of this.columns ){

				let td = tr.querySelector( `:scope > [data-area="td"][data-column="${col.name}"]` );
				let label = td?.querySelector( ':scope > label' );
				if( !label ) continue;

				if( col.autoIncrement ){

					let num = rowIndex + 1;
					rowData[ col.name ] = num;
					label.textContent = String( num );

				} else {

					this.resolveAsyncCellDisplay( col, rowData, label );

				}

			}

		});

	}

	subscribeEventHandlers(){

		let { container, nodes } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		handlers.button( 'add', 'click', ( btn ) => {

			if( bobber.elementInstances.get( btn ) !== this ) return;
			this.addRow();

		}, this, scopeNameClass );

		handlers.button( 'toggle-move', 'click', ( btn ) => {

			if( bobber.elementInstances.get( btn ) !== this ) return;
			this.toggleActionMode( 'move', btn );

		}, this, scopeNameClass );

		handlers.button( 'toggle-delete', 'click', ( btn ) => {

			if( bobber.elementInstances.get( btn ) !== this ) return;
			this.toggleActionMode( 'delete', btn );

		}, this, scopeNameClass );

		handlers.button( 'delete', 'click', ( btn ) => {

			if( bobber.elementInstances.get( btn ) !== this ) return;
			let tr = btn.closest( '[data-area="tr"]' );
			if( tr ) this.deleteRow( tr );

		}, this, scopeNameClass );

		handlers.button( 'move', 'pointerdown', ( btn, ctx ) => {

			if( bobber.elementInstances.get( btn ) !== this ) return;
			let tr = btn.closest( '[data-area="tr"]' );
			if( !tr ) return;

			let { signal } = pointerHelper.startDrag( ctx.originalEvent, tr, btn );

			if( signal ){

				tr.addEventListener( 'drag', e => {

					let { startIndex, stopIndex } = e.detail;
					let rows = this.dataValue;
					let [ moved ] = rows.splice( startIndex, 1 );
					rows.splice( stopIndex, 0, moved );

					this.refreshAutoIncrement();
					this.emitDataChanged( 'moveRow' );

				}, { signal } );

			}

		}, this, scopeNameClass );

		handlers.area( 'td', 'pointerdown', ( td, ctx ) => {

			if( ctx.originalEvent.button !== 0 ) return;

			if( td.closest( '[data-control][data-type="bobber.table"]' ) !== container ) return;

			if( td.hasAttribute( 'readonly' ) || td === this.activeCell ) return;

			ctx.originalEvent.preventDefault();

			this.switchActiveCell( td, ctx.originalEvent );

		}, this, scopeNameClass );

		handlers.control( `${this.prop.name}`, 'data-changed', ( el, ctx ) => {

			let detail = ctx.originalEvent?.detail;
			if( !detail?.control || detail.control === this ) return;
			if( !this.activeCell?.contains( detail.control.container ) ) return;

			ctx.stop();
			this.emitDataChanged( detail.reason ?? 'cellChange' );

			let isComposite = detail.control.container?.classList?.contains( 'is-composite' );

			if( isComposite && !detail.control.isEditing?.() ){

				let cellNode = this.activeCell;
				let isNewRow = Boolean( cellNode?.closest( '[data-area="tr"]' )?.dataset.isNew );

				this.deactivateCell( cellNode );

				if( isNewRow && detail.reason !== 'outFocus' && detail.reason !== 'clear' ){

					this.focusNextEditableCell( cellNode );

				}

			}

		}, this, scopeNameClass );

		handlers.control( `${this.prop.name}`, 'input-deactivate-editing', ( el, ctx ) => {

			let detail = ctx.originalEvent?.detail;
			if( !detail?.control || detail.control === this ) return;
			if( !this.activeCell?.contains( detail.control.container ) ) return;

			let isComposite = detail.control.container?.classList?.contains( 'is-composite' );
			if( isComposite && detail.reason !== 'pressEscape' ) return;

			let cellNode = this.activeCell;
			let isNewRow = Boolean( cellNode?.closest( '[data-area="tr"]' )?.dataset.isNew );

			core.queueMacrotask( () => {

				if( this.activeCell !== cellNode ) return;

				this.deactivateCell( cellNode );

				if( isNewRow && [ 'pressEnter', 'valueChoice' ].includes( detail.reason ) ){

					this.focusNextEditableCell( cellNode );

				}

			});

		}, this, scopeNameClass );

		handlers.control( `${this.prop.name}`, 'focusout', ( el, ctx ) => {

			if( !this.activeCell ) return;

			let { relatedTarget } = ctx.originalEvent;
			if( relatedTarget && this.activeCell.contains( relatedTarget ) ) return;

			let cellNode = this.activeCell;
			let cellControl = this.activeCellControl;

			let finish = () => {

				core.queueMacrotask( () => {

					if( this.activeCell !== cellNode ) return;
					if( cellNode.contains( document.activeElement ) ) return;

					this.deactivateCell( cellNode );

				}, 30 );

			};

			if( cellControl?.wait?.controlLosesFocus ){

				queueMicrotask( () => {

					cellControl.wait.controlLosesFocus.callWhenReady( finish );

				});

			} else {

				finish();

			}

		}, this, scopeNameClass );

	}

	async switchActiveCell( cellNode, originalEvent = null ){

		if( !cellNode || this.activeCell === cellNode ) return;

		if( this.activeCell ){

			let prevCtrl = this.activeCellControl;
			await prevCtrl?.wait?.controlLosesFocus?.getWhenReady?.();
			this.deactivateCell( this.activeCell );

		}

		await this.activateCell( cellNode, originalEvent );

	}

	async activateCell( cellNode, originalEvent = null ){

		if( !cellNode || cellNode.hasAttribute( 'readonly' ) ) return;

		let tr = cellNode.closest( '[data-area="tr"]' );
		let rowData = this.rowMap.get( tr );
		let colName = cellNode.dataset.column;
		let col = this.columns.find( c => c.name === colName );

		if( !tr || !rowData || !col ) return;

		this.activeCell = cellNode;
		this.activeRow = tr;

		let width = cellNode.getBoundingClientRect().width;
		cellNode.style.width = `${width}px`;
		cellNode.style.flex = 'none';

		cellNode.classList.add( 'focus' );
		tr.classList.add( 'focus' );

		await bobber.controls.importPromise( col.type );
		let ControlClass = bobber.controls.get( col.type );
		if( !ControlClass ) return;

		let rowOpts = this.buildRowOpts( rowData );
		let cellProp = this.buildCellControlProp( col );
		let cellControl = this.activeCellControl = new ControlClass( cellProp, rowOpts, this );

		let ctrlNode = cellControl.getContainer();
		cellNode.replaceChildren( ctrlNode );

		await cellControl.wait?.controlReady?.getWhenReady?.();

		if( this.activeCell !== cellNode ) return;

		if( cellControl.activateEditing ){

			cellControl.activateEditing( {
				reason: originalEvent ? 'click' : 'focus',
				originalEvent
			});

		} else {

			cellControl.focus?.();

		}

	}

	deactivateCell( cellNode ){

		if( !cellNode || this.activeCell !== cellNode ) return;

		let tr = this.activeRow;
		let rowData = tr ? this.rowMap.get( tr ) : null;
		let colName = cellNode.dataset.column;
		let col = this.columns.find( c => c.name === colName );
		let cellControl = this.activeCellControl;

		let text = cellControl?.displayValue ?? ( rowData && col ? this.getFastCellDisplay( col, rowData ) : '' );

		cellControl?.disconnect?.();

		cellNode.classList.remove( 'focus' );
		cellNode.style.width = '';
		cellNode.style.flex = '';

		let label = document.createElement( 'label' );
		if( col?.controlType ) label.dataset.type = col.controlType;
		label.textContent = text;

		cellNode.replaceChildren( label );

		if( tr ){

			tr.classList.remove( 'focus' );
			delete tr.dataset.isNew;

		}

		this.activeCell = null;
		this.activeCellControl = null;
		this.activeRow = null;

	}

	focusNextEditableCell( currentCellNode ){

		let tr = currentCellNode?.closest( '[data-area="tr"]' );
		if( !tr ) return;

		let cells = Array.from( tr.querySelectorAll( ':scope > [data-area="td"]:not(.is-action-cell)' ) );
		let idx = cells.indexOf( currentCellNode );

		let nextCell = cells.slice( idx + 1 ).find( td => !td.hasAttribute( 'readonly' ) );

		if( nextCell ){

			tr.dataset.isNew = '1';
			this.switchActiveCell( nextCell );

		}

	}

	addRow( initialRow = {} ){

		if( this.activeCell ){

			this.deactivateCell( this.activeCell );

		}

		let rows = this.dataValue;
		let rowData = { ...initialRow };

		for( let col of this.columns ){

			if( !( col.name in rowData ) ){

				rowData[ col.name ] = col.autoIncrement ? rows.length + 1 : '';

			}

		}

		rows.push( rowData );

		let tr = this.buildRowNode( rowData, rows.length - 1 );
		tr.dataset.isNew = '1';
		this.nodes.tbody?.append( tr );

		this.emitDataChanged( 'addRow' );

		let firstEditable = tr.querySelector( ':scope > [data-area="td"]:not([readonly]):not(.is-action-cell)' );
		if( firstEditable ){

			core.queueMacrotask( () => this.switchActiveCell( firstEditable ) );

		}

		return rowData;

	}

	deleteRow( tr ){

		if( this.activeRow === tr ){

			this.deactivateCell( this.activeCell );

		}

		let trList = Array.from( this.nodes.tbody?.children ?? [] );
		let index = trList.indexOf( tr );

		if( index !== -1 ){

			this.dataValue.splice( index, 1 );

		}

		tr.remove();
		this.refreshAutoIncrement();
		this.emitDataChanged( 'deleteRow' );

	}

	refreshAutoIncrement(){

		let rows = this.dataValue;
		let trList = Array.from( this.nodes.tbody?.children ?? [] );

		trList.forEach( ( tr, idx ) => {

			let rowData = this.rowMap.get( tr ) ?? rows[ idx ];
			if( !rowData ) return;

			for( let col of this.columns ){

				if( !col.autoIncrement ) continue;

				let num = idx + 1;
				rowData[ col.name ] = num;

				let label = tr.querySelector( `:scope > [data-area="td"][data-column="${col.name}"] > label` );
				if( label ) label.textContent = String( num );

			}

		});

	}

	toggleActionMode( mode, button ){

		let isActivate = this.actionMode !== mode;

		this.nodes.legend?.querySelectorAll( 'button.active' ).forEach( btn => btn.classList.remove( 'active' ) );

		this.actionMode = isActivate ? mode : '';

		if( isActivate ){

			button.classList.add( 'active' );

		}

		if( this.activeCell ){

			this.deactivateCell( this.activeCell );

		}

		this.renderHeader();
		this.renderRows();

	}

	emitDataChanged( reason ){

		EventHandlers.emit( this.container, 'data-changed', {
			control: this,
			name: this.prop.name,
			reason,
			value: this.dataValue
		});

	}

	get dataValue(){

		let list = valueByPath.get( this.opts, this.prop.pathData, null );

		if( !Array.isArray( list ) ){

			list = [];
			valueByPath.set( this.opts, this.prop.pathData, list );

		}

		return list;

	}

	setDataValue( value, syncDisplay = false ){

		valueByPath.set( this.opts, this.prop.pathData, Array.isArray( value ) ? value : [] );

		if( syncDisplay ){

			this.renderRows();

		}

	}

	async switchOpts( newOpts, withDependencies, applyCallbacks = [] ){

		if( this.activeCell ){

			this.deactivateCell( this.activeCell );

		}

		let clonedRows = structuredClone( this.dataValue );

		if( withDependencies ){

			let baseOpts = Object.create( this.opts ?? {} );

			await Promise.all(

				this.columns.map( async col => {

					if( col.autoIncrement || !col.type ) return;

					await bobber.controls.importPromise( col.type );

					let ControlClass = bobber.controls.get( col.type );

					if( !ControlClass ) return;

					let tempControl = new ControlClass( this.buildCellControlProp( col ), baseOpts, this );

					try {

						await tempControl.warmup?.();

						await tempControl.switchOpts?.( newOpts, true, [] );

						console.log( `[ col: ${col.name} tempControl.warmup().switchOpts() ] ` );

					} finally {

						tempControl.disconnect?.();

					}

				})

			);

		}

		applyCallbacks.push( () => {

			this.setDataValue( clonedRows, true );

		});

		super.switchOpts( newOpts, withDependencies, applyCallbacks );

	}








	disconnect(){

		if( this.activeCell ){

			this.deactivateCell( this.activeCell );

		}

		super.disconnect();

	}

}


bobber.controls.register( 'bobber.table', Table );
//bobber.controls.register( 'table', Table );


console.log( '[ Table:: Инициализация модуля ]' );

export { Table };

/* Описание, Примеры, Examples

	=============================================================================
	СПЕЦИФИКАЦИЯ КОНТРОЛА ( bobber.table )
	=============================================================================
	Табличный контрол с ленивым редактированием ячеек и встроенным композитом.
	В режиме покоя рендерит лёгкие <label> с представлениями (displayValue),
	а при клике/навигации монтирует живой контрол колонки на контексте строки.

	ОСНОВНЫЕ СВОЙСТВА PROP:
	- name: string               -> Имя контрола
	- type: 'bobber.table'       -> Тип контрола
	- title: string              -> Заголовок в легенде
	- pathData: string           -> Путь к массиву строк в opts (по умолчанию prop.name)
	- readOnly: boolean          -> Запрет редактирования, добавления и удаления
	- emptyText: string          -> Текст пустой таблицы (по умолчанию 'Добавьте строки в таблицу')
	- toolbar: { add, move, delete } -> Кнопки управления строками в шапке
	- columns: Object | Array    -> Описание колонок:
	    - name: string           -> Имя поля в объекте строки
	    - type: string           -> Тип контрола ячейки ('bobber.input', 'bobber.refInput', 'bobber.dateInput', 'bobber.dependentControl' и др.)
	    - title: string          -> Заголовок колонки
	    - pathData: string       -> Относительный путь внутри объекта строки (по умолчанию name)
	    - autoIncrement: boolean -> Автонумерация строк (1, 2, 3...)
	    - readOnly: boolean      -> Запрет редактирования колонки
	    - className: string      -> CSS-классы ширины ('fl1', 'fl2', 'fl4')

	ПРИМЕР КОНФИГУРАЦИИ ( Расписание проекта ):
	schedules: {
		name: 'schedules',
		type: 'bobber.table',
		title: 'Расписание',
		pathData: 'data.schedules',
		columns: {
			n: {
				name: 'n',
				title: 'п/п',
				autoIncrement: true,
				readOnly: true,
				className: 'fl1'
			},
			recurrenceComposite: {
				name: 'recurrenceComposite',
				type: 'bobber.dependentControl',
				title: 'Расписание',
				pathData: '',
				className: 'fl4',
				master: {
					name: 'recurrence',
					type: 'bobber.refInput',
					placeholder: 'Периодичность',
					pathData: 'recurrence',
					pathEntityList: 'enums.schedule.recurrence'
				},
				slave: {
					attr: {
						name: 'recurrenceDay',
						pathData: 'recurrenceDay',
						placeholder: 'Значение'
					},
					cases: {
						week: {
							type: 'bobber.refInput',
							placeholder: 'День недели',
							pathEntityList: 'enums.schedule.week'
						},
						month: {
							type: 'bobber.refInput',
							placeholder: 'День месяца',
							pathEntityList: 'enums.schedule.month'
						},
						just: {
							type: 'bobber.dateInput',
							format: 'date',
							placeholder: 'Точная дата',
							pickerContainer: 'tooltip'
						}
					}
				}
			},
			timeSlot: {
				name: 'timeSlot',
				type: 'bobber.refInput',
				title: 'Время суток',
				pathData: 'timeSlot',
				pathEntityList: 'enums.schedule.timeSlot',
				className: 'fl2'
			}
		}
	}

*/
