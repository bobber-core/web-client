
// import { EntityList } from '/lib/bobber/control/entityList/index.js';


import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import atomControls from '/lib/bobber/control/atoms/index.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { Dialog } from '/lib/bobber/control/dialog/index.js';

import { MediaEvents } from '/lib/bobber/utils/mediaEvents.js';


import filterSortingStates from '/lib/bobber/control/filterSorting/states.js';

import objectMatchHelper from '/lib/bobber/control/filterSorting/objectMatchHelper.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];


const ToolbarButtons = Object.freeze({

	add:( name ) =>  `
		<button class="btn btn-link" name=${name}-add>
			<i class="glyphicon glyphicon-plus"></i>
			<span>Добавить</span>
		</button>`,

	setting:( name ) =>  `
		<button class="btn" name="${name}-setting">
			<i class="bi bi-sliders"></i>
		</button>`,

	filtsort:( name ) =>  `
		<button class="btn" name="${name}-filtsort">
			<i class="bi bi-filter"></i>
		</button>`,

	edit:( name ) =>  `
		<button class="btn" name="list-mode" data-mode="edit">
			<i class="glyphicon glyphicon-pencil"></i>
		</button>`,

	move:( name ) =>  `
		<button class="btn" name="list-mode" data-mode="move">
			<i class="glyphicon glyphicon-sort"></i>
		</button>`,

	delete:( name ) =>  `
		<button class="btn" name="list-mode" data-mode="delete">
			<i class="glyphicon glyphicon-trash"></i>
		</button>`

});

const RowButtons = Object.freeze({

	edit:( name ) => `
		<button class="btn btn-link" name=${name}-edit data-role="list-mode" title="Редактировать">
			<i class="bi bi-pencil-square"></i>
		</button>`,

	move:( name ) => `
		<button class="btn btn-link" name=${name}-move data-role="list-mode" title="Переместить">
			<i class="bi bi-grip-vertical"></i>
		</button>`,

	delete:( name ) => `
		<button class="btn btn-link" name=${name}-delete data-role="list-mode" title="Удалить">
			<i class="bi bi-x"></i>
		</button>`

});


let scopeNameClass = 'EntityList';
 
class EntityList extends atomControls.BaseControl {

	nodes = {
		toolbar: null,
		list: null,
		detail: null
	};

    constructor( prop, opts, parent ){

		super( prop, opts, parent );

		prop.toolbar ??= {};

		prop.toolbar.add ??= false;
		prop.toolbar.edit ??= false;
		prop.toolbar.move ??= false;
		prop.toolbar.delete ??= false;

		prop.useHandlers ??= {};

		if( !prop.elemList.render ){

			Object.defineProperty( prop.elemList, 'render', {
				value: controlCore.compileTemplateFunction( 'elem', prop.elemList.template ),
				enumerable: false
			});

		}

		if( prop.elemDetail ){

			prop.elemDetail.modal ??= {};
			prop.elemDetail.modal.title ??= 'Элемент списка';

			if( !prop.elemDetail.render ){

				Object.defineProperty( prop.elemDetail, 'render', {
					value: controlCore.compileTemplateFunction( 'elem', prop.elemDetail.template ),
					enumerable: false
				});

			}

		}

		prop.tegs ??= {};
		prop.tegs.list ??= 'ul';
		prop.tegs.elem ??= 'li';
		prop.tegs.detail ??= 'div';

		Object.defineProperty( prop, '_control', { value: this, writable: true, enumerable: false } ); 

    }

	buildContainerNodes(){
		
        let { ctr, prop, nodes, opts } = this;


        let container = this.container = document.createElement( 'section' );

		bobber.nodeContexter.set( container, this );

		container.className = 'control';

		container.dataset.name = `${prop.name}`;
		container.dataset.entity = `${prop.name}`;
		container.dataset.type = `entity-list`;


		let listMode, firstElemNode;

		let dataList = valueByPath.get( opts, prop.pathData, [] );


		{ // toolbar

			let displayToolbar = false;

			let toolbar = nodes.toolbar = document.createElement( 'div' );

			toolbar.className = 'toolbar';

			let toolbarLeft = document.createElement( 'div' );

			toolbar.append( toolbarLeft );

			toolbarLeft.className = 'btn-group left';

			for( let btnName of [ 'add' ] ){

				if( prop.toolbar[ btnName ] ){

					toolbarLeft.insertAdjacentHTML( 'beforeend', ToolbarButtons[ btnName ]( prop.name ) );

					displayToolbar = true;

				}

			}


			let toolbarRight = document.createElement( 'div' );

			toolbar.append( toolbarRight );

			toolbarRight.className = 'btn-group right';

			for( let btnName of [ 'filtsort', 'edit', 'move',  'delete', 'setting' ] ){

				if( prop.toolbar[ btnName ] ){

					toolbarRight.insertAdjacentHTML( 'beforeend', ToolbarButtons[ btnName ]( prop.name ) );

					displayToolbar = true;

				}

			}

			listMode = valueByPath.get( opts, prop.pathListMode, '' );

			if( listMode ){

				toolbarRight.querySelector( `button[data-mode=${listMode}]` )?.classList?.add?.('active');

			}

			if( displayToolbar ){

				container.append( toolbar );

			}

			if( prop.toolbar.filtsort ){

				let { filters, sorts } = prop;

				if( filters || sorts ){

					let button = toolbar.querySelector( `button[name="${prop.name}-filtsort"]` );

					let section = document.createElement( 'section' );

					section.className = 'entity-states';

					let context = { section, prop, opts };

					container.append( section );

					if( prop.dataSource === 'memory' ){

						EntityList.updateStatsFilterFacets( dataList, filters, opts );

					}

					filterSortingStates.attach( button , context );

					filterSortingStates.renderFilters( context );

				}

			}

		}

		{ // list

			let listNode = nodes.list = document.createElement( prop.tegs.list );

			listNode.className = 'list';

			container.append( listNode );

			let { filters = {} , sorts = {}  } = prop;

			for( let elem of dataList ){

				let filterMatches = prop.dataSource === 'memory' ?
					EntityList.everyFilterMatches( elem, filters, opts ) :
					true; // Из базы данных список приходит отфильтрованным

				if( filterMatches ){

					let elemNode = EntityList.buildElemListNodeByPropAndListMode( prop, listMode, elem);

					listNode.append( elemNode );

					firstElemNode ??= elemNode;

				}

			}

		}

		{ // detail

			if( prop.elemDetail ){

				let detailNode = nodes.detail = document.createElement( prop.tegs.detail );

				detailNode.className = 'detail';

				container.append( detailNode );

				EntityList.buildElemDetailNodeByElemListNode( firstElemNode );

			}

		}

		return container;

	}

	getContainer(){

		let container = this.buildContainerNodes();

		this.subscribeEventHandlers();

		return container;

	}


	subscribeEventHandlers(){

		let { container, nodes, prop } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		if( prop.elemDetail ){

			handlers.media( 'screen', 'resize', ( container, ctx ) => {

				let { mediaMode } = ctx.rootEvent.detail;

				if( mediaMode !== 'mobile' ){

					// Нужно вывести в детали активную строку

					let activeEntityNode = this.getActiveEntityNode() ?? nodes.list.firstElementChild;

					if( !activeEntityNode ) return;

					EntityList.buildElemDetailNodeByElemListNode( activeEntityNode );

				};

			}, this, scopeNameClass );

			handlers.entity( prop.elemList.name, 'click', ( entity, ctx ) => {

				EntityList.buildElemDetailNodeByElemListNode( entity, ctx.originalEvent );

			}, this, scopeNameClass );

		}

	}


	getActiveEntityNode(){

		return this.nodes.list.querySelector( ':scope > .active' );

	}

	setActiveEntityNode( entityNode ){

		this.nodes.list.querySelectorAll( ':scope > .active' ).forEach(
			s => s.classList.remove( 'active' )
		);

		entityNode?.classList?.add?.( 'active' );

		return entityNode;

	}


	disconnect(){

		let { toolbar, list, detail } = this.nodes;

		bobber.untrackNodes( [ toolbar, detail ] );

		bobber.untrackNodes( list?.children );

		super.disconnect();

	}


	static onClickListMode( button ){

		let activeClass = 'active';

		let isActivate = !button.classList.contains( activeClass );

		let section = button.closest( '.control[data-type=entity-list]' );

		let control = bobber.nodeContexter.get( section );

		let toolbar = control.nodes.toolbar;

		let list = control.nodes.list;


		toolbar.querySelectorAll( `button[name=list-mode].${activeClass}` ).forEach( btn => {

			btn.classList.remove( activeClass );

		});


		if( isActivate ){

			button.classList.add( activeClass );

		}

		let listMode = isActivate ? button.dataset.mode : '';


		let  { prop, opts } = control;

		valueByPath.set( opts, prop.pathListMode, listMode );

		let name = prop.elemList.name;

		let newButtonHtml = RowButtons?.[ listMode ]?.( name ) ?? '';

		// <<--2026-12-28
		//- 
		//- list.querySelectorAll( `:scope > [data-entity="${name}"]` ).forEach( elemNode => {
		//- 
		//- 	elemNode.querySelector( 'button[data-role=list-mode]' )?.remove();
		//- 
		//- 	if( newButtonHtml ){
		//- 
		//- 		elemNode.insertAdjacentHTML( 'beforeend', newButtonHtml );
		//- 
		//- 	}
		//- 
		//- });
		// -->> 2026-12-28

		// <<++2026-12-28
		list.querySelectorAll( `:scope > [data-entity="${name}"] > [data-area="list-mode"]` ).forEach( areaListMode => {

			areaListMode.replaceChildren();

			if( newButtonHtml ){

				areaListMode.insertAdjacentHTML( 'beforeend', newButtonHtml );

			}

		});
		// ++>> 2026-12-28

    }

	static buildElemListNodeByListNode( listNode, elem ){
		
		let section = listNode.closest( '.control[data-type=entity-list]' );

		let control = bobber.nodeContexter.get( section );

		if( control ){

			let  { prop, opts } = control;

			let listMode = valueByPath.get( opts, prop.pathListMode, '' );

			let elemNode = EntityList.buildElemListNodeByPropAndListMode( prop, listMode, elem);

			return elemNode;

		}

	}

	static buildElemListNodeByPropAndListMode( prop, listMode, elem ){

		let elemNode = document.createElement( prop.tegs.elem );

		bobber.nodeContexter.set( elemNode, { prop, elem } );

		let { elemList } = prop;

		let { name, render } = elemList;

		elemNode.dataset.entity = name;

		if( elem.id ){

			elemNode.dataset.id = elem.id;

		}

		elemNode.innerHTML = render( elem ) ?? '';

		let newButtonHtml = RowButtons?.[ listMode ]?.( name ) ?? '';

		if( newButtonHtml ) {

		 	let areaListMode = elemNode.querySelector( '[data-area="list-mode"]' );

			areaListMode?.replaceChildren();

			areaListMode?.insertAdjacentHTML( 'beforeend', newButtonHtml );

		 }

		return elemNode;

	}

	static buildElemDetailNodeByElemListNode( elemNode, e ){

		if( !elemNode ) return;

		let section = elemNode.closest( '.control[data-type=entity-list]' );

		let control = bobber.nodeContexter.get( section );

		let detailNode = control.nodes.detail;

		if( !detailNode ) return;

		let { prop, elem } = bobber.nodeContexter.get( elemNode ) || {}; if( !prop || !elem ) return;

		let html = () => {

			return prop.elemDetail.render( elem ) ?? '';

		};

		control.setActiveEntityNode( elemNode );
		
		let compact = MediaEvents.checkMediaMode( 'screen', 'mobile' );

		if( compact ){ // Компактное отображение

			if( e ){ // Только если интерактивное нажатие

				Dialog.show(

					{
						id: 'dialogEntityListDetailModal',
						root: detailNode.parentNode,
						...control.prop.elemDetail.modal
					},

					{

						open: ( e ) => {

							e.dialog.displayHTML( html() );

						}

					}

				);

			}

		}

		else { // Обычный режим отображения

			if( elem.id ){

				detailNode.dataset.id = elem.id;

			}

			detailNode.innerHTML = html();

		}

	}

	static everyFilterMatches( elem, filters = {}, data = {} ){ // Проверяет соответствие элемента установленным фильтрам

        return objectMatchHelper.isFilterListMatch( filters, data, elem );

	}

	static updateStatsFilterFacets( list, filters = {}, data = {} ){

		let filterItems = filters.items ?? [];

		let facetsStats = {};

		for( let filter of filters.items ){

			let states = objectMatchHelper.getStatsFilterFacets( filter, filters, data, list );

			facetsStats[ filter.key ] = states;

			valueByPath.set( data, filters.pathStats, facetsStats );

		}

	}

}


bobber.controls.register( 'entityList', EntityList );


export { EntityList };