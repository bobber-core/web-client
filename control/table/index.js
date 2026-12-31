// import { Table } from '/lib/bobber/control/table/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import pointerHelper from '/lib/bobber/utils/pointerHelper/index.js';

import toaster from '/lib/bobber/control/toaster/index.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { Toolbar } from '/lib/bobber/control/atoms/toolbar/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';

import { ControlContextIsolator } from '/lib/bobber/control/controlContextIsolator.js';

import { uiLocalStateManager } from '/lib/bobber/service/uiLocalStateManager.js';







import sheet from './index.css' with { type: 'css' };


document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'Table';


function normalizeTableItem( key, rawItem ){

	let item = { ...rawItem };

	item.name ??= key;
	item.title ??= '';
	item.defaultTitle = item.title;

	let rawWidth = Number( item.width );

	item.width = Number.isFinite( rawWidth ) && rawWidth > 0 ? rawWidth : 1;

	if( 'path_data' in item ) item.pathData ??= item.path_data;
	if( 'autoincrement' in item ) item.autoIncrement ??= item.autoincrement;
	if( 'readonly' in item ) item.readOnly ??= item.readonly;
	if( 'value_type' in item ) item.controlType ??= item.value_type;
	if( 'class' in item ) item.className ??= item.class;

	item.autoIncrement ??= false;
	item.readOnly ??= false;

	if( item.autoIncrement ){

		item.virtual = true;

	} else {

		item.type ??= 'bobber.input';
		item.pathData ??= item.name;

	}

	return item;

}


function resolveRowPath( path ){

	if( !path ) return 'data';
	if( path.startsWith( 'data.' ) || path.startsWith( 'enums.' ) ) return path;

	return `data.${path}`;

}

function applyCellMaxHeight( node, maxCellHeight ){

	if( !node ) return;

	let lines = Number( maxCellHeight );

	if( !Number.isFinite( lines ) || lines <= 0 ) return;

	node.classList.add( 'has-cell-wrap' );

	node.style.setProperty( '--table-cell-max-lines', String( lines ) );

}


let TABLE_TOOLBAR_PRESETS = Object.freeze({

	edit: {
		type: 'button',
		role: 'toggle-edit',
		mode: 'edit',
		icon: 'glyphicon-pencil',
		title: 'Редактировать',
		tooltip: 'Редактировать записи',
		placement: 'auto'
	},

	move: {
		type: 'button',
		role: 'toggle-move',
		mode: 'move',
		icon: 'glyphicon-sort',
		title: 'Переместить',
		tooltip: 'Переместить строки',
		placement: 'auto'
	},

	delete: {
		type: 'button',
		role: 'toggle-delete',
		mode: 'delete',
		icon: 'glyphicon-trash',
		title: 'Удалить',
		tooltip: 'Удалить строки',
		placement: 'auto'
	},

	columnSettings: {
		type: 'button',
		role: 'column-settings',
		icon: 'bi-sliders',
		title: 'Настройка колонок',
		placement: 'menu'
	}

});


class TableColumnLayout {


	state = {
		weights: {},
		scale: 1,
		order: [],
		titles: {},
		hidden: []
	};

	constructor( hub ){

		this.hub = hub;
		this.state = this.load();

	}

	load(){

		let saved = uiLocalStateManager.get( this.hub, 'columnLayout', null );

		return {
			weights: saved?.weights && typeof saved.weights === 'object' ? saved.weights : {},
			scale: Number.isFinite( saved?.scale ) && saved.scale >= 1 ? saved.scale : 1,
			order: Array.isArray( saved?.order ) ? saved.order.filter( name => typeof name === 'string' ) : [],
			titles: saved?.titles && typeof saved.titles === 'object' ? saved.titles : {},
			hidden: Array.isArray( saved?.hidden ) ? saved.hidden.filter( name => typeof name === 'string' ) : []
		};

	}

	save(){

		let hasWeights = Object.keys( this.state.weights ).length > 0;
		let hasScale = this.state.scale > 1.001;
		let hasOrder = this.state.order.length > 0;
		let hasTitles = Object.keys( this.state.titles ).length > 0;
		let hasHidden = this.state.hidden.length > 0;
		let hasState = hasWeights || hasScale || hasOrder || hasTitles || hasHidden;

		uiLocalStateManager.setFilled( this.hub, 'columnLayout', hasState ? this.state : null );

	}

	reset(){

		this.state.weights = {};
		this.state.scale = 1;
		this.apply();
		this.save();

	}

	applyColumnsConfig(){

		let { hub } = this;
		let { order, titles, hidden } = this.state;
		let allCols = hub.allColumns;

		if( order.length ){

			let byName = new Map( allCols.map( col => [ col.name, col ] ) );
			let sorted = [];

			for( let name of order ){

				let col = byName.get( name );
				if( col ){

					sorted.push( col );
					byName.delete( name );

				}

			}

			for( let col of byName.values() ){

				sorted.push( col );

			}

			hub.allColumns = sorted;

		}

		let hiddenSet = new Set( hidden );

		for( let col of hub.allColumns ){

			let customTitle = titles[ col.name ];
			col.title = typeof customTitle === 'string' && customTitle.trim() !== '' ? customTitle : col.defaultTitle;
			col.visible = !hiddenSet.has( col.name );

		}

		let visibleCols = hub.allColumns.filter( col => col.visible );

		if( !visibleCols.length && hub.allColumns.length ){

			hub.allColumns[ 0 ].visible = true;
			visibleCols = [ hub.allColumns[ 0 ] ];

		}

		hub.columns = visibleCols;

	}


	updateColumnsConfig( rows ){

		let nextOrder = [];
		let nextTitles = {};
		let nextHidden = [];

		for( let row of rows ){

			nextOrder.push( row.name );

			if( row.visible === false ){

				nextHidden.push( row.name );

			}

			let title = String( row.title ?? '' ).trim();
			if( title !== '' && title !== row.defaultTitle ){

				nextTitles[ row.name ] = title;

			}

		}

		let isDefaultOrder = nextOrder.length === this.hub.defaultColumnOrder.length
			&& nextOrder.every( ( name, idx ) => name === this.hub.defaultColumnOrder[ idx ] );

		this.state.order = isDefaultOrder ? [] : nextOrder;
		this.state.titles = nextTitles;
		this.state.hidden = nextHidden;

		this.applyColumnsConfig();
		this.save();

	}

	apply(){

		let { hub } = this;
		let { table } = hub.nodes;
		if( !table ) return;

		let tracks = hub.columns.map( col => {

			let saved = this.state.weights[ col.name ];
			let weight = Number.isFinite( saved ) && saved > 0 ? saved : col.width;

			return `minmax(44px, ${Number( weight.toFixed( 4 ) )}fr)`;

		});

		if( hub.actionMode ){

			tracks.push( '4rem' );

		}

		let scale = Math.max( 1, this.state.scale || 1 );

		table.style.setProperty( '--table-scale', String( Number( scale.toFixed( 4 ) ) ) );
		table.style.setProperty( '--table-columns', tracks.join( ' ' ) );

	}

	startResize( e, resizer ){

		let { hub } = this;
		let { nodes, columns } = hub;
		let bodyNode = nodes.body;

		let th = resizer.closest( '[data-area="th"]' );
		let colIndex = columns.findIndex( c => c.name === th?.dataset.column );
		if( colIndex === -1 || !bodyNode ) return;

		let thNodes = Array.from( nodes.thead.querySelectorAll( '[data-area="th"]:not(.is-action-cell)' ) );
		let startWidths = thNodes.map( node => node.getBoundingClientRect().width );
		let startDataTotal = startWidths.reduce( ( sum, w ) => sum + w, 0 );
		if( startDataTotal <= 0 ) return;

		let actionWidth = nodes.thead.querySelector( '[data-area="th"].is-action-cell' )?.getBoundingClientRect().width ?? 0;
		let viewportWidth = bodyNode.clientWidth;
		let baseDataWidth = Math.max( 1, viewportWidth - actionWidth );

		let minWidth = 44;
		let isLastCol = colIndex === columns.length - 1;

		pointerHelper.startResize( e, resizer, {

			onMove: ({ deltaX }) => {

				let delta = deltaX;
				let widths = [ ...startWidths ];

				if( isLastCol ){

					widths[ colIndex ] = Math.max( minWidth, startWidths[ colIndex ] + delta );

				} else {

					let rightStart = startWidths[ colIndex + 1 ];
					let minDelta = minWidth - startWidths[ colIndex ];
					let maxFreeShrink = rightStart - minWidth;

					if( delta < minDelta ) delta = minDelta;

					if( delta <= maxFreeShrink ){

						widths[ colIndex ] = startWidths[ colIndex ] + delta;
						widths[ colIndex + 1 ] = rightStart - delta;

					} else {

						widths[ colIndex ] = startWidths[ colIndex ] + delta;
						widths[ colIndex + 1 ] = minWidth;

					}

				}

				let newDataTotal = widths.reduce( ( sum, w ) => sum + w, 0 );
				let newScale = Math.max( 1, ( newDataTotal + actionWidth ) / viewportWidth );

				let ratio = newScale === 1 ? baseDataWidth / newDataTotal : 1;
				let normalizedWidths = widths.map( w => w * ratio );
				let sumNorm = normalizedWidths.reduce( ( sum, w ) => sum + w, 0 );

				columns.forEach( ( col, i ) => {
					this.state.weights[ col.name ] = ( normalizedWidths[ i ] / sumNorm ) * columns.length;
				});

				this.state.scale = newScale;
				this.apply();

				if( newScale > 1 && delta > 0 ){

					bodyNode.scrollLeft = bodyNode.scrollWidth;

				}

			},

			onEnd: () => this.save()

		});

	}

}

class TableRenderer {

	constructor( hub ){

		this.hub = hub;

	}

	buildContainerNodes(){

		let { hub } = this;
		if( hub.container ) return hub.container;

		let { prop, nodes } = hub;
		let container = hub.container = controlCore.buildControlContainer( prop, 'div', hub );

		if( prop.className ) container.classList.add( prop.className );
		if( prop.layout ) container.setAttribute( 'data-layout', prop.layout );
		if( prop.readOnly ) container.setAttribute( 'readonly', '' );

		applyCellMaxHeight( container, prop.maxCellHeight );

		if( prop.showLegend && prop.title ){

			let legend = nodes.legend = controlCore.buildControlArea( 'legend', 'div' );
			let label = document.createElement( 'label' );
			label.textContent = `${prop.title}:`;
			legend.append( label );
			container.append( legend );

		}

		let toolbarNode = hub.toolbar.buildNode();

		if( toolbarNode ){

			nodes.toolbar = toolbarNode;

			container.append( toolbarNode );

			if( !prop.readOnly ){

				if( hub.toolbar.getState( 'move' ) ) hub.actionMode = 'move';
				else if( hub.toolbar.getState( 'delete' ) ) hub.actionMode = 'delete';

			}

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

	renderCellLabel( label, text, icon = '' ){

		if( !label ) return;

		if( icon ){

			let iconNode = controlCore.getIconNode( icon );

			label.replaceChildren( iconNode, document.createTextNode( ` ${text ?? ''}` ) );

		} else {

			label.textContent = text ?? '';

		}

	}

	renderHeader(){

		let { hub } = this;
		let { thead } = hub.nodes;
		if( !thead ) return;

		thead.replaceChildren();

		let tr = controlCore.buildControlArea( 'tr', 'div' );

		hub.columns.forEach( ( col, idx ) => {

			let th = controlCore.buildControlArea( 'th', 'div' );
			th.dataset.column = col.name;
			if( col.className ) th.classList.add( ...col.className.split( /\s+/ ) );

			let titleNode = controlCore.buildControlArea( 'th-title', 'span' );
			titleNode.textContent = col.title;
			th.append( titleNode );

			let isLast = !hub.actionMode && idx === hub.columns.length - 1;
			let resizer = pointerHelper.createResizer({ edge: isLast ? 'flush' : '' });
			th.append( resizer );

			tr.append( th );

		});

		if( hub.actionMode ){

			let actionTh = controlCore.buildControlArea( 'th', 'div' );
			actionTh.classList.add( 'is-action-cell' );
			tr.append( actionTh );

		}


		thead.append( tr );

		hub.columnLayout.apply();

	}

	renderRows(){

		let { hub } = this;
		let { tbody } = hub.nodes;
		if( !tbody ) return;

		tbody.replaceChildren();

		hub.dataValue.forEach( ( rowData, rowIndex ) => {

			tbody.append( this.buildRowNode( rowData, rowIndex ) );

		});

		this.applySearchFilter();

	}

	buildRowNode( rowData, rowIndex ){

		let { hub } = this;
		let tr = controlCore.buildControlArea( 'tr', 'div' );

		hub.rowMap.set( tr, rowData );

		for( let col of hub.columns ){

			tr.append( this.buildCellNode( col, rowData, rowIndex ) );

		}

		if( hub.actionMode ){

			tr.append( this.buildActionCellNode() );

		}

		return tr;

	}

	buildCellNode( col, rowData, rowIndex ){

		let { hub } = this;
		
		let td = controlCore.buildControlArea( 'td', 'div' );
		td.dataset.column = col.name;
		if( col.className ) td.classList.add( ...col.className.split( /\s+/ ) );

		let isReadOnly = hub.prop.readOnly || col.readOnly || col.autoIncrement;

		if( isReadOnly ){

			td.setAttribute( 'readonly', '' );

		} else {

			td.setAttribute( 'tabindex', '0' );

		}

		let label = document.createElement( 'label' );
		if( col.controlType ) label.dataset.type = col.controlType;

		if( col.autoIncrement ){

			let num = rowIndex + 1;
			rowData[ col.name ] = num;
			label.textContent = String( num );

		}

		td.append( label );

		return td;

	}

	buildActionCellNode(){

		let { hub } = this;

		let td = controlCore.buildControlArea( 'td', 'div' );

		td.classList.add( 'is-action-cell' );

		if( hub.actionMode === 'move' ){

			let btn = controlCore.buildControlButton( { role: 'move', icon: 'bi-grip-vertical' }, hub );
			btn.title = 'Переместить';
			td.append( btn );

		} else

		if( hub.actionMode === 'delete' ){

			let btn = controlCore.buildControlButton( { role: 'delete', icon: 'bi-x' }, hub );
			btn.title = 'Удалить';
			td.append( btn );

		}

		return td;

	}

	refreshAutoIncrement(){

		let { hub } = this;
		let rows = hub.dataValue;
		let trList = Array.from( hub.nodes.tbody?.children ?? [] );

		trList.forEach( ( tr, idx ) => {

			let rowData = hub.rowMap.get( tr ) ?? rows[ idx ];
			if( !rowData ) return;

			for( let col of hub.columns ){

				if( !col.autoIncrement ) continue;

				let num = idx + 1;
				rowData[ col.name ] = num;

				let label = tr.querySelector( `:scope > [data-area="td"][data-column="${col.name}"] > label` );
				if( label ) label.textContent = String( num );

			}

		});

	}

	applySearchFilter(){

		let { hub } = this;
		let { tbody } = hub.nodes;
		if( !tbody ) return;

		let query = hub.searchQuery;
		let trList = Array.from( tbody.children );
		let visibleCount = 0;

		for( let tr of trList ){

			if( !query ){

				tr.classList.remove( 'is-filtered-out' );
				visibleCount++;
				continue;

			}

			let labels = tr.querySelectorAll( ':scope > [data-area="td"]:not(.is-action-cell) > label' );
			let matched = false;

			for( let label of labels ){

				if( label.textContent.toLowerCase().includes( query ) ){

					matched = true;
					break;

				}

			}

			tr.classList.toggle( 'is-filtered-out', !matched );

			if( matched ) visibleCount++;

		}

		let isEmptySearch = Boolean( query ) && trList.length > 0 && visibleCount === 0;

		tbody.classList.toggle( 'is-empty-search', isEmptySearch );
		tbody.dataset.emptyText = isEmptySearch ? hub.prop.emptySearchText : hub.prop.emptyText;

	}

}

class TableCellEditor {

	activeCell = null;

	activeCellControl = null;

	activeRow = null;

	constructor( hub ){

		this.hub = hub;

	}

	async switchTo( cellNode, originalEvent = null ){

		if( !cellNode || this.activeCell === cellNode ) return;

		if( this.activeCell ){

			let prevCtrl = this.activeCellControl;
			await prevCtrl?.wait?.controlLosesFocus?.getWhenReady?.();
			this.close( this.activeCell );

		}

		await this.open( cellNode, originalEvent );

	}

	async open( cellNode, originalEvent = null ){

		let { hub } = this;
		if( !cellNode || cellNode.hasAttribute( 'readonly' ) ) return;

		let tr = cellNode.closest( '[data-area="tr"]' );
		let rowData = hub.rowMap.get( tr );
		let colName = cellNode.dataset.column;
		let col = hub.columns.find( c => c.name === colName );

		if( !tr || !rowData || !col ) return;

		this.activeCell = cellNode;
		this.activeRow = tr;

		cellNode.removeAttribute( 'tabindex' );
		cellNode.classList.add( 'focus' );
		tr.classList.add( 'focus' );

		await bobber.controls.importPromise( col.type );
		let ControlClass = bobber.controls.get( col.type );
		if( !ControlClass ) return;

		let rowOpts = hub.buildRowOpts( rowData );
		let cellProp = hub.buildCellControlProp( col );
		let cellControl = this.activeCellControl = new ControlClass( cellProp, rowOpts, hub );

		let ctrlNode = cellControl.getContainer();
		cellNode.replaceChildren( ctrlNode );

		await cellControl.wait?.controlReady?.getWhenReady?.();

		if( this.activeCell !== cellNode ) return;

		if( cellControl.activateEditing ){

			cellControl.activateEditing({
				reason: originalEvent ? 'click' : 'focus',
				originalEvent
			});

		} else {

			cellControl.focus?.();

		}

	}

	close( cellNode = this.activeCell ){

		if( !cellNode || this.activeCell !== cellNode ) return;

		let { hub } = this;
		let tr = this.activeRow;
		let rowData = tr ? hub.rowMap.get( tr ) : null;
		let colName = cellNode.dataset.column;
		let col = hub.columns.find( c => c.name === colName );
		let cellControl = this.activeCellControl;

		let text = cellControl?.displayValue ?? ( rowData && col ? hub.getFastCellDisplay( col, rowData ) : '' );
		let icon = cellControl?.displayIcon ?? '';

		cellControl?.disconnect?.();

		cellNode.classList.remove( 'focus' );

		if( !hub.prop.readOnly && !col?.readOnly && !col?.autoIncrement ){

			cellNode.setAttribute( 'tabindex', '0' );

		}

		let label = document.createElement( 'label' );
		if( col?.controlType ) label.dataset.type = col.controlType;
		hub.renderer.renderCellLabel( label, text, icon );

		cellNode.replaceChildren( label );


		if( tr ){

			tr.classList.remove( 'focus' );
			delete tr.dataset.isNew;

		}

		this.activeCell = null;
		this.activeCellControl = null;
		this.activeRow = null;

	}

	focusNextEditable( currentCellNode ){

		let tr = currentCellNode?.closest( '[data-area="tr"]' );
		if( !tr ) return;

		let cells = Array.from( tr.querySelectorAll( ':scope > [data-area="td"]:not(.is-action-cell)' ) );
		let idx = cells.indexOf( currentCellNode );
		let nextCell = cells.slice( idx + 1 ).find( td => !td.hasAttribute( 'readonly' ) );

		if( nextCell ){

			tr.dataset.isNew = '1';
			this.switchTo( nextCell );

		}

	}

	runAfterBlur( callback ){

		let prevCell = this.activeCell;
		let prevControl = this.activeCellControl?.getFocusRoot?.() ?? this.activeCellControl;

		if( !prevCell || !prevControl ){

			callback();
			return;

		}

		let proceed = () => {

			if( this.activeCell === prevCell && prevCell.contains( document.activeElement ) ) return;
			callback();

		};

		if( prevControl.wait?.controlLosesFocus ){

			queueMicrotask( () => {

				prevControl.wait.controlLosesFocus.callWhenReady( proceed );

			});

		} else {

			queueMicrotask( proceed );

		}

	}

}


class Table extends BaseControl {

	renderer = null;

	columnLayout = null;

	cellEditor = null;

	nodes = {
		legend: null,
		body: null,
		table: null,
		thead: null,
		toolbar: null,
		tbody: null,
		skeleton: null
	};

	toolbar = null;

	allColumns = [];

	columns = [];

	rowMap = new WeakMap();

	actionMode = '';

	searchQuery = '';

	#lastPointerDownEvent = null;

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
		prop.emptySearchText ??= 'Ничего не найдено';

		this.actionMode = '';

		prop.toolbar ??= prop.readOnly ? {} : {
			items: {
				add: true,
				divider: true,
				actionMode: {
					type: 'toggleButtons',
					allowEmpty: true,
					title: 'Режимы таблицы',
					itemsAttr: {
						layout: 'icon'
					},
					items: {
						move: { placement: 'menu' },
						delete: { placement: 'menu' }
					}
				},
				columnSettings: true
			}
		};

		this.allColumns = this.#parseItems( prop.items ?? prop.columns );
		this.defaultColumnOrder = this.allColumns.map( col => col.name );

		controlCore.registerTwilightProp( 'instanceControl', prop, this );

		this.columnLayout = new TableColumnLayout( this );
		this.columnLayout.applyColumnsConfig();

		this.toolbar = new Toolbar( this, prop.toolbar, this.opts ).registerPresets( TABLE_TOOLBAR_PRESETS );


		this.renderer = new TableRenderer( this );


		this.cellEditor = new TableCellEditor( this );

	}

	#parseItems( rawItems )
	{

		if( Array.isArray( rawItems ) ){

			return rawItems.map( ( item, idx ) => normalizeTableItem( item.name ?? `col_${idx}`, item ) );

		}

		if( core.isObject( rawItems ) ){

			return Object.entries( rawItems ).map( ( [ key, item ] ) => normalizeTableItem( key, item ) );

		}

		return [];

	}

	async warmup(){

		this.initModifiers();

		let baseOpts = Object.create( this.opts ?? {} );
		let payload = {
			parentControl: this,
			prepareItem: col => this.buildCellControlProp( col )
		};

		await controlCore.withHeadlessControls( this.columns, baseOpts, () => {}, payload );

		this.wait.controlReady.doneOne();

		await this.wait.controlReady.getWhenReady();

	}

	getContainer(){

		let container = this.renderer.buildContainerNodes();

		this.subscribeEventHandlers();

		this.wait.runTrack( 'controlBusy', async () => {

			await this.warmup();
			await this.syncAllRowsDisplay();

		});

		return container;

	}

	buildRowOpts( rowData ){

		let rowOpts = Object.create( this.opts ?? {} );

		rowOpts.data = rowData;
		rowOpts.rootData = this.opts?.data;

		return rowOpts;

	}

	buildCellControlProp( column ){

		let cellMaxLines = Number( this.prop.maxCellHeight );

		let cellProp = {
			...column,
			showLegend: false,
			layout: 'stacked',
			buttons: column.buttons ?? {},
			pathData: resolveRowPath( column.pathData ),
			rows: column.rows ?? 1,
			resize: column.resize ?? 'none'
		};

		if( Number.isFinite( cellMaxLines ) && cellMaxLines > 0 ){

			cellProp.maxRows ??= cellMaxLines;

		}

		if( this.prop.readOnly ) cellProp.readOnly = true;

		return cellProp;

	}

	toggleSkeletonState( show ){

		let { body, skeleton } = this.nodes;
		if( !body ) return;

		if( show ){

			body.classList.add( 'is-loading' );

			if( !skeleton ){

				let skeletonNode = this.nodes.skeleton = controlCore.buildControlArea( 'skeleton', 'div' );

				body.append( skeletonNode );

			}

		} else {

			body.classList.remove( 'is-loading' );
			this.nodes.skeleton?.remove?.();
			this.nodes.skeleton = null;

		}

	}


	getFastCellDisplay( col, rowData ){

		let ref = rowData?.[ `${col.name}_ref` ];

		if( core.isObject( ref ) && core.isFilled( ref.title ) ){

			return String( ref.title );

		}

		if( !col.pathData ) return '';

		let val = valueByPath.get( rowData, col.pathData, '' );

		if( core.isNil( val ) || typeof val === 'object' ) return '';

		return String( val );

	}

	async syncAllRowsDisplay(){

		let rows = this.dataValue;
		let trList = Array.from( this.nodes.tbody?.children ?? [] );

		this.renderer.refreshAutoIncrement();

		if( !trList.length ) return;

		await Promise.all(

			trList.map( async ( tr, rowIndex ) => {

				let rowData = this.rowMap.get( tr ) ?? rows[ rowIndex ];
				if( !rowData ) return;

				let payload = {
					parentControl: this,
					prepareItem: col => this.buildCellControlProp( col )
				};

				await controlCore.withHeadlessControls( this.columns, this.buildRowOpts( rowData ), controls => {

					for( let ctrl of controls ){

						let label = tr.querySelector( `:scope > [data-area="td"][data-column="${ctrl.prop.name}"] > label` );
						if( label?.isConnected ) this.renderer.renderCellLabel( label, ctrl.displayValue ?? '', ctrl.displayIcon ?? '' );

					}

				}, payload );

			})

		);

		this.renderer.applySearchFilter();

	}

	subscribeEventHandlers(){

		let { container, prop, cellEditor, columnLayout } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		handlers.button( 'add', 'click', btn => {

			if( btn.closest( '[data-control][data-type="bobber.table"]' ) !== container ) return;
			cellEditor.runAfterBlur( () => this.addRow() );

		}, this, scopeNameClass );

		handlers.button( 'delete', 'click', btn => {

			if( bobber.elementInstances.get( btn ) !== this ) return;
			let tr = btn.closest( '[data-area="tr"]' );
			if( tr ) this.deleteRow( tr );

		}, this, scopeNameClass );

		handlers.button( 'column-settings', 'click', btn => {

			if( btn.closest( '[data-control][data-type="bobber.table"]' ) !== container ) return;
			cellEditor.runAfterBlur( () => this.openColumnSettingsDialog() );

		}, this, scopeNameClass );

		handlers.button( 'move', 'pointerdown', ( btn, ctx ) => {

			if( bobber.elementInstances.get( btn ) !== this ) return;
			let tr = btn.closest( '[data-area="tr"]' );
			let { table } = this.nodes;
			if( !tr || !table ) return;

			let colsTemplate = table.style.getPropertyValue( '--table-columns' );
			let rowWidth = table.offsetWidth;

			let dragSheet = new CSSStyleSheet();
			dragSheet.replaceSync(`
				[data-control][data-type="bobber.table"] [data-area="table"].is-dragging [data-area="tbody"] {
					display: block;
					grid-column: 1 / -1;
				}
				[data-control][data-type="bobber.table"] [data-area="table"].is-dragging [data-area="tr"],
				[data-area="tr"].drag-element {
					display: grid;
					grid-template-columns: ${colsTemplate};
					width: ${rowWidth}px;
				}
			`);

			document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, dragSheet ];
			table.classList.add( 'is-dragging' );

			let restoreGrid = () => {
				table.classList.remove( 'is-dragging' );
				document.adoptedStyleSheets = document.adoptedStyleSheets.filter( s => s !== dragSheet );
			};

			let { signal } = pointerHelper.startDrag( ctx.originalEvent, tr, btn );

			if( signal ){

				tr.addEventListener( 'drag', e => {

					let { startIndex, stopIndex } = e.detail;
					let [ moved ] = this.dataValue.splice( startIndex, 1 );
					this.dataValue.splice( stopIndex, 0, moved );

					this.renderer.refreshAutoIncrement();
					this.emitDataChanged( 'moveRow' );

				}, { signal } );

				signal.addEventListener( 'abort', restoreGrid, { once: true } );

			} else {

				restoreGrid();

			}

		}, this, scopeNameClass );

		handlers.button( 'toggle-move', 'click', btn => {

			if( btn.closest( '[data-control][data-type="bobber.table"]' ) !== container ) return;
			cellEditor.runAfterBlur( () => this.toggleActionMode( 'move' ) );

		}, this, scopeNameClass );

		handlers.button( 'toggle-delete', 'click', btn => {

			if( btn.closest( '[data-control][data-type="bobber.table"]' ) !== container ) return;
			cellEditor.runAfterBlur( () => this.toggleActionMode( 'delete' ) );

		}, this, scopeNameClass );

		handlers.area( 'td', 'pointerdown', ( td, ctx ) => {

			if( ctx.originalEvent.button !== 0 ) return;
			if( td.closest( '[data-control][data-type="bobber.table"]' ) !== container ) return;
			if( td.hasAttribute( 'readonly' ) || td === cellEditor.activeCell ) return;

			this.#lastPointerDownEvent = ctx.originalEvent;

		}, this, scopeNameClass );

		handlers.area( 'td', 'focusin', ( td, ctx ) => {

			if( td.closest( '[data-control][data-type="bobber.table"]' ) !== container ) return;
			if( td.hasAttribute( 'readonly' ) || td === cellEditor.activeCell ) return;

			let processFocus = () => {

				if( cellEditor.activeCell === td ) return;
				if( document.activeElement !== td && !td.contains( document.activeElement ) ) return;

				let pointerEvent = this.#lastPointerDownEvent;
				this.#lastPointerDownEvent = null;

				cellEditor.switchTo( td, pointerEvent );

			};

			let relatedControlContainer = ctx.originalEvent?.relatedTarget?.closest?.( '[data-control]' );
			let relatedControl = bobber.nodeContexter.get( relatedControlContainer )?.getFocusRoot?.();

			if( relatedControl?.wait?.controlLosesFocus ){

				queueMicrotask( () => relatedControl.wait.controlLosesFocus.callWhenReady( processFocus ) );

			} else {

				queueMicrotask( processFocus );

			}

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'data-changed', ( el, ctx ) => {

			let detail = ctx.originalEvent?.detail;
			if( !detail?.control || detail.control !== cellEditor.activeCellControl ) return;

			ctx.stop();
			this.emitDataChanged( detail.reason ?? 'cellChange' );

			let isComposite = detail.control.container?.classList?.contains( 'is-composite' );

			if( isComposite && !detail.control.isEditing?.() ){

				let cellNode = cellEditor.activeCell;
				let isNewRow = Boolean( cellNode?.closest( '[data-area="tr"]' )?.dataset.isNew );

				core.queueMacrotask( () => {

					if( cellEditor.activeCell !== cellNode ) return;
					cellEditor.close( cellNode );

					if( isNewRow && detail.reason !== 'outFocus' && detail.reason !== 'clear' ){

						cellEditor.focusNextEditable( cellNode );

					}

				});

			}

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'input-deactivate-editing', ( el, ctx ) => {

			let detail = ctx.originalEvent?.detail;
			if( !detail?.control || detail.control !== cellEditor.activeCellControl ) return;

			let cellNode = cellEditor.activeCell;
			let isNewRow = Boolean( cellNode?.closest( '[data-area="tr"]' )?.dataset.isNew );

			core.queueMacrotask( () => {

				if( cellEditor.activeCell !== cellNode ) return;
				cellEditor.close( cellNode );

				if( isNewRow && [ 'pressEnter', 'valueChoice' ].includes( detail.reason ) ){

					cellEditor.focusNextEditable( cellNode );

				}

			});

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'focusout', ( el, ctx ) => {

			if( !cellEditor.activeCell ) return;

			let { relatedTarget } = ctx.originalEvent;
			if( relatedTarget && cellEditor.activeCell.contains( relatedTarget ) ) return;

			let cellNode = cellEditor.activeCell;
			let cellControl = cellEditor.activeCellControl;

			let finish = () => {

				core.queueMacrotask( () => {

					if( cellEditor.activeCell !== cellNode ) return;
					if( cellNode.contains( document.activeElement ) ) return;

					cellEditor.close( cellNode );

				}, 30 );

			};

			if( cellControl?.wait?.controlLosesFocus ){

				queueMicrotask( () => cellControl.wait.controlLosesFocus.callWhenReady( finish ) );

			} else {

				finish();

			}

		}, this, scopeNameClass );

		handlers.area( 'resizer', 'pointerdown', ( resizer, ctx ) => {

			let e = ctx.originalEvent;
			if( e.button !== 0 ) return;

			e.preventDefault();
			e.stopPropagation();

			columnLayout.startResize( e, resizer );

		}, this, scopeNameClass );

		handlers.area( 'resizer', 'doublepress', ( resizer, ctx ) => {

			ctx.originalEvent.stopPropagation();
			columnLayout.reset();

		}, this, scopeNameClass );


		this.toolbar?.onSearch( handlers, value => {

			this.setSearchQuery( value )

		}, this, scopeNameClass );


	}

	addRow( initialRow = {} ){

		this.cellEditor.close();

		let rows = this.dataValue;
		let rowData = { ...initialRow };

		for( let col of this.allColumns ){

			if( !( col.name in rowData ) ){

				rowData[ col.name ] = col.autoIncrement ? rows.length + 1 : '';

			}

		}

		rows.push( rowData );


		let tr = this.renderer.buildRowNode( rowData, rows.length - 1 );
		tr.dataset.isNew = '1';

		this.nodes.tbody?.append( tr );
		this.emitDataChanged( 'addRow' );

		let firstEditable = tr.querySelector( ':scope > [data-area="td"]:not([readonly]):not(.is-action-cell)' );

		if( firstEditable ){

			core.queueMacrotask( () => this.cellEditor.switchTo( firstEditable ) );

		}

		return rowData;

	}

	deleteRow( tr ){

		if( this.cellEditor.activeRow === tr ){

			this.cellEditor.close();

		}

		let trList = Array.from( this.nodes.tbody?.children ?? [] );
		let index = trList.indexOf( tr );

		if( index !== -1 ) this.dataValue.splice( index, 1 );

		tr.remove();

		this.renderer.applySearchFilter();

		this.renderer.refreshAutoIncrement();

		this.emitDataChanged( 'deleteRow' );

	}

	setActionMode( mode = '' ){

		let nextMode = [ 'move', 'delete' ].includes( mode ) ? mode : '';

		if( this.actionMode === nextMode ) return;

		this.actionMode = nextMode;

		this.cellEditor.close();
		this.renderer.renderHeader();
		this.renderer.renderRows();
		this.wait.runTrack( 'controlBusy', () => this.syncAllRowsDisplay() );

	}



	toggleActionMode( mode ){

		let nextMode = this.actionMode !== mode ? mode : '';

		this.setActionMode( nextMode );

	}

	setSearchQuery( query = '' ){

		let nextQuery = String( query ?? '' ).trim().toLowerCase();

		if( this.searchQuery === nextQuery ) return;

		this.searchQuery = nextQuery;

		this.cellEditor.close();
		this.renderer.applySearchFilter();

	}

	async openColumnSettingsDialog(){

		await bobber.controls.importPromise( 'bobber.dialog' );
		let DialogClass = bobber.controls.get( 'bobber.dialog' );
		if( !DialogClass ) return;

		let buildSettingsRows = () => this.allColumns.map( col => ({
			name: col.name,
			defaultTitle: col.defaultTitle || col.name,
			visible: col.visible !== false,
			title: col.title
		}) );

		let dialogOpts = {
			data: {
				columns: buildSettingsRows()
			}
		};

		let items = {
			columnsTable: {
				name: 'columnsTable',
				type: 'bobber.table',
				showLegend: false,
				pathData: 'data.columns',
				toolbar: {},
				items: {
					columnConfig: {
						name: 'columnConfig',
						type: 'bobber.switchableControl',
						title: 'Отображение и название колонки',
						pathData: '',
						pathSwitch: 'visible',
						pathControl: 'title',
						placeholder: 'По умолчанию'
					}
				}
			}
		};

		let getInnerTable = dialog => dialog.controlsList.find( ctrl => ctrl.prop?.name === 'columnsTable' );

		let dialogProp = {
			id: `dialogColumnSettings_${this.prop.name}`,
			title: 'Настройка колонок',
			backdropLocked: true,
			footer: {
				buttons: [
					{
						name: 'reset-columns',
						title: 'Сбросить'
					}
				],
				cancelButton: 'Отмена',
				confirmButtons: 'Сохранить'
			}
		};

		let open = e => {

			let { dialog } = e;

			dialog.displayItems( items, dialogOpts, [ 'columnsTable' ] );

			let innerTable = getInnerTable( dialog );
			innerTable?.setActionMode( 'move' );

			let handlers = dialog.getParentEventHandlers( dialog.nodes.footer );
			handlers.button( 'reset-columns', 'click', () => {

				let tableCtrl = getInnerTable( dialog );
				if( !tableCtrl ) return;

				let defaultRows = this.defaultColumnOrder.map( name => {

					let col = this.allColumns.find( c => c.name === name );
					let defTitle = col?.defaultTitle ?? name;

					return {
						name,
						defaultTitle: defTitle || name,
						visible: true,
						title: defTitle
					};

				});

				tableCtrl.setDataValue( defaultRows, true );

			}, dialog, `${scopeNameClass}:columnSettings` );

		};

		let confirm = async e => {

			let { dialog } = e;
			let innerTable = getInnerTable( dialog );

			if( innerTable?.cellEditor?.activeCell ){

				e.preventStandard();
				await innerTable.cellEditor.activeCellControl?.wait?.controlLosesFocus?.getWhenReady?.();
				innerTable.cellEditor.close();
				dialog.confirm( e.action, e.context, e.originalEvent );
				return;

			}

			let hasVisible = dialogOpts.data.columns.some( row => row.visible !== false );

			if( !hasVisible ){

				e.preventStandard();
				toaster.warning( 'Оставьте видимой хотя бы одну колонку' );
				return;

			}

			this.columnLayout.updateColumnsConfig( dialogOpts.data.columns );

			this.renderer.renderHeader();
			this.renderer.renderRows();
			this.wait.runTrack( 'controlBusy', () => this.syncAllRowsDisplay() );

		};

		DialogClass.show( dialogProp, { open, confirm } );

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

			this.renderer.renderRows();

			this.wait.runTrack( 'controlBusy', () => this.syncAllRowsDisplay() );

		}

	}


	async switchOpts( newOpts, withDependencies, applyCallbacks = [] ){

		this.cellEditor.close();

		let clonedRows = structuredClone( this.dataValue );

		if( withDependencies ){

			let baseOpts = Object.create( this.opts ?? {} );
			let payload = {
				parentControl: this,
				prepareItem: col => this.buildCellControlProp( col )
			};

			await controlCore.withHeadlessControls( this.columns, baseOpts, async controls => {

				await Promise.all( controls.map( c => c.switchOpts?.( newOpts, true, [] ) ) );

			}, payload );

		}

		applyCallbacks.push( () => {

			if( this.toolbar ){

				this.toolbar.opts = newOpts;
				this.toolbar.switchOpts?.( newOpts );

			}

			this.setDataValue( clonedRows, true );

		});


		super.switchOpts( newOpts, withDependencies, applyCallbacks );


	}

	disconnect(){

		this.cellEditor.close();

		this.toggleSkeletonState( false );

		this.toolbar?.disconnect?.();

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
	- name: string						-> Имя контрола
	- type: 'bobber.table'				-> Тип контрола
	- title: string						-> Заголовок в легенде
	- pathData: string					-> Путь к массиву строк в opts (по умолчанию prop.name)
	- readOnly: boolean					-> Запрет редактирования, добавления и удаления
	- maxCellHeight: number				-> Максимальная высота ячеек в строках (1, 2, 3...); включает перенос строк вместо «...»
	- emptyText: string					-> Текст пустой таблицы (по умолчанию 'Добавьте строки в таблицу')
	- emptySearchText: string			-> Текст заглушки при отсутствии совпадений в поиске (по умолчанию 'Ничего не найдено')

	- toolbar: Object								-> Конфигурация адаптивного Toolbar (с подключёнными TABLE_TOOLBAR_PRESETS):
	    - name: string								-> Имя тулбара для пути хранения в localStorage (по умолчанию 'toolbar')
	    - itemsAttr: Object							-> Общие атрибуты кнопок тулбара
	    - items: Object								-> Словарь элементов тулбара (поддерживает вызов <preset>: true или <preset>: { ... }):
	        - add: boolean | Object					-> Базовый пресет: кнопка добавления строки (placement: 'main')
	        - divider: true | { type: 'divider' }	-> Базовый пресет: разделитель (<hr>), прижимающий следующие элементы к правому краю
	        - search: boolean | Object				-> Базовый пресет: поле поиска в тулбаре (по умолчанию mode: 'expand')
	        - edit: boolean | Object				-> Табличный пресет: кнопка режима редактирования (role: 'toggle-edit', mode: 'edit')
	        - move: boolean | Object				-> Табличный пресет: кнопка режима перетаскивания строк (role: 'toggle-move', mode: 'move')
	        - delete: boolean | Object				-> Табличный пресет: кнопка режима удаления строк (role: 'toggle-delete', mode: 'delete')
	        - columnSettings: boolean | Object		-> Табличный пресет: кнопка открытия диалога настройки видимости, порядка и заголовков колонок
	        - <key>: Object							-> Произвольная кнопка (type: 'button', placement: 'main'|'auto'|'menu', layout: 'link'|'icon')
	        - <groupKey>: Object					-> Группа кнопок или переключателей (type: 'buttonGroup'|'toggleButtons'|'radio'|'checkbox', items: { move: true, delete: { placement: 'menu' } })


	- items: Object | Array				-> Описание колонок:
	    - name: string					-> Имя поля в объекте строки
	    - type: string					-> Тип контрола ячейки ('bobber.input', 'bobber.refInput', 'bobber.dateInput', 'bobber.dependentControl' и др.)
	    - title: string					-> Заголовок колонки
	    - pathData: string				-> Относительный путь внутри объекта строки (по умолчанию name)
	    - autoIncrement: boolean		-> Автонумерация строк (1, 2, 3...)
	    - readOnly: boolean				-> Запрет редактирования колонки
   	    - width: number					-> Относительная ширина колонки в долях (1, 2, 4 — по умолчанию 1)



	ПРИМЕР КОНФИГУРАЦИИ ( Расписание проекта ):
	schedules: {
		name: 'schedules',
		type: 'bobber.table',
		title: 'Расписание',
		pathData: 'data.schedules',
		items: {
			n: {
				name: 'n',
				title: 'п/п',
				autoIncrement: true,
				readOnly: true,
				width: 1
			},
			recurrenceComposite: {
				name: 'recurrenceComposite',
				type: 'bobber.dependentControl',
				title: 'Расписание',
				pathData: '',
				width: 4,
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
				width: 2
			}
		}
	}


	ПРИМЕР КОНФИГУРАЦИИ С КАСТОМНЫМ TOOLBAR:
	toolbarDemo: {
		name: 'toolbarDemo',
		type: 'bobber.table',
		title: 'Записи с адаптивным тулбаром',
		pathData: 'data.records',
		toolbar: {
			items: {
				add: { title: 'Добавить запись', placement: 'main' },
				divider: true,
				export: { role: 'export', icon: 'bi-download', title: 'Экспорт', placement: 'auto' },
				actionMode: {
					type: 'toggleButtons',
					allowEmpty: true,
					title: 'Действия со строками',
					itemsAttr: { layout: 'icon' },
					items: {
						move:   { role: 'toggle-move',   value: 'move',   icon: 'glyphicon-sort',  tooltip: 'Переместить строки', placement: 'main' },
						delete: { role: 'toggle-delete', value: 'delete', icon: 'glyphicon-trash', tooltip: 'Удалить строки',     placement: 'menu' }
					}
				}
			}
		},
		items: {
			code: { name: 'code', type: 'bobber.input', title: 'Код', pathData: 'code', width: 2 },
			description: { name: 'description', type: 'bobber.input', title: 'Описание', pathData: 'description', width: 4 }
		}
	}



*/