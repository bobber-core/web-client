
// import filterSortingStates from '/lib/bobber/control/filterSorting/states.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { Dialog } from '/lib/bobber/control/dialog/index.js';

import { ContextMenu } from '/lib/bobber/control/contextMenu/index.js';

import { ControlContextIsolator } from '/lib/bobber/control/controlContextIsolator.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';



import sheet from './states.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];



let actionNodeRegistry = new WeakMap();


function camelToPascalStyle( str ){ // Делает первый символ в верхнем регистре

	return str.replace( /^./, c => c.toUpperCase() );

}

function getFilterByContext( targetBtn, context ){

	let { prop, opts } = context;

	let { filters } = prop;


	let node = targetBtn.closest( '.state.filter' );

	if( !node ) return;

	let key = node.dataset.for;


	let filter = filters.items.find( f => f.key === key );

	return filter;

}

function toggleValueInChipList( value, list ){

	// Добавляет или убирает переданное значение
	// За исключением случая, когда остаётся одно значение

	if( Array.isArray( list ) ){

		if( list.includes( value ) ){

			return list.length == 1 ? list : list.filter( s => s !== value );

		} else {

			return [ value, ...list ];

		}

	} else {

		if( value === list ){

			return value;

		} else 

		if( list ){

			return [ value, list ];

		} else {

			return value;

		}

	}

}

let factories = {};

factories[ 'filter' ] = {

	buildFilterNode( context, key ){

		let span = document.createElement( 'div' );

		span.className = 'state filter';

		span.dataset.for = key;

		span.setAttribute( 'tabindex',  "0" );

		actionNodeRegistry.set( span, { name: 'showFilter', context } );



		let button = document.createElement( 'button' );

		button.setAttribute( 'title', 'Сбросить фильтр' );

		button.insertAdjacentHTML( 'beforeend', '<i class="bi bi-x"></i>' );

		span.append( button );

		actionNodeRegistry.set( button, { name: 'clearFilter', context } );


		return span;

	},

	pathData( prop, filter ){

		let { filters } = prop;

		let pathData = `${filters.pathData}.${filter.key}`;

		return pathData;

	},

	render( context, filter ){

		let { section } = context;

		if( !section ) return;

		let { key, badge } = filter;

		let node = section.querySelector(`[data-for="${key}"]`);

		let represent;

		{ // Получение значения

			let pascalType = camelToPascalStyle( filter.type );

			represent = factories?.[`filter${pascalType}`]?.represent?.( filter, context );

		}

		{ // Подготовка нод

			if( !represent ){ // Удаляем

				node?.remove();

				return;

			} else

			if( node ){   // Обновляем

				node.querySelectorAll( 'span, div' ).forEach( s => s.remove() );

			} else

			{ // Создаём новый

				node = factories.filter.buildFilterNode( context, key );

				section.append( node );

			}

		}

		{ // Установка значения

			let span = document.createElement( 'span' );

			span.className = "title";

			span.insertAdjacentHTML( 'afterbegin', `${badge}:` );

			node.prepend( span );


			let div = document.createElement( 'div' );

			div.className = "chips";

			span.insertAdjacentElement( 'afterend', div );

			if( typeof represent == 'string' ){

				let strong = document.createElement( 'strong' );

				strong.textContent = represent;

				div.insertAdjacentElement( 'afterbegin', strong );

			}
			
			else { // fragment

				div.append( represent );

			}

		}

	},

	emitСhange( target, filter, value, context ){

		let { prop, opts } = context;

		let pathData = factories.filter.pathData( prop, filter );

		valueByPath.set( opts, pathData, value );

		EventHandlers.emit( target, 'filter-changed', { filter, value } );

		factories.filter.render( context, filter );

	}

}

factories[ 'filterSearch' ] = {

	show( filter, target, context ){

		let { prop, opts } = context;

		let pathData = factories.filter.pathData( prop, filter );

		let curValue = valueByPath.get( opts, pathData, '' );

		let dialogOpts = { value: curValue };

		Dialog.prompt( filter.title, 'string', ( value = '' ) => {

			value = value.trim();

			if( value !== curValue ){

				factories.filter.emitСhange( target, filter, value, context );

			}

		}, dialogOpts );

	},

	represent( filter, context ){

		let { prop, opts } = context;

		let pathData = factories.filter.pathData( prop, filter );

		let value = valueByPath.get( opts, pathData, '' );

		return value;

	}

	/* Пример

		{
			key: 'search',
			title: "Поиск по тексту",
			badge: 'Поиск',
			icon: 'bi-search',
			type: 'search',
			fields: 'title, tasks[{title}]',
			ifFilled: true
		},

	*/

};

factories[ 'filterLabelList' ] = {

	show( filter, target, context ){

		let { prop, opts } = context;

		let pascalKey = camelToPascalStyle( filter.key );

		let pathData = factories.filter.pathData( prop, filter );

		let dialogProp = {
			id: `dialogFilterLabelList${pascalKey}`,
			title: filter.title,
			backdropLocked: true,
			standardCommands: true,
			root: target.parentNode
		};

		let open = ( e ) => {

			let { dialog } = e;

			let imap = { fieldset: [ 'filter' ] };

			let items = {

				filter: {

					name: 'filter',
					type: 'bobber.labelList',
					controlType: filter.controlType ?? 'checkbox',
					dataAs: filter.dataAs ?? 'value',
					pathList: filter.pathList,
					pathData,
					presetPath: filter.presetPath,
					presetCount: filter.presetCount ?? true,
					actions: filter.actions,
					columns: filter.columns ?? 'auto',
					maxHeight: filter.maxHeight

				}

			};

			dialog.displayItems( items, opts, imap );

			dialog.contextIsolator = new ControlContextIsolator( dialog.controlsList, opts );

		};

		let confirm = ( e ) => {

			let { dialog } = e;

			e.preventStandard();

			dialog.contextIsolator.commit();

			let value = valueByPath.get( opts, pathData, [] );

			factories.filter.emitСhange( target, filter, value, context );

			dialog.close();

		};

		Dialog.show( dialogProp, { open, confirm } );

	},

	represent( filter, context ){
		
		let { prop, opts } = context;

		let { pathList } = filter;

		let pathData = factories.filter.pathData( prop, filter );

		let value = valueByPath.get( opts, pathData, '' );

		let list = valueByPath.get( opts, pathList, [] );

		let valueList = Array.isArray( value )  ? value : [ value ];

		let titleList = [];

		for( let s of valueList ){

			if( core.isObject( s ) ){

				if( s.title ){

					titleList.push( s.title );

				}else{

					continue;

				}

			} else 

			if( filter?.dataAs == 'title' ){

				titleList.push( s );

			}

			else { // value

				let ref = list.find( f => f.id === s );

				if( ref?.title ){

					titleList.push( ref.title );

				}

			}

		}

		let title = titleList.join(', ');

		return title;

	}

	/* Пример

		{
			key: 'tags',
			title: "Фильтр по тегам",
			badge: 'Теги',
			icon: 'bi-tags',
			type: 'labelList',
			comparison: '=',
			fields: 'tags[]',
			pathList: 'enums.tags',
			dataAs: 'title',
			ifFilled: true
		},
	
	*/

};

factories[ 'filterPresetSet' ] = {

	show( filter, target, context ){

		let { prop, opts } = context;

		let pascalKey = camelToPascalStyle( filter.key );

		let pathData = factories.filter.pathData( prop, filter );

		let dialogProp = {
			id: `dialogFilterPresetSet${pascalKey}`,
			title: filter.title,
			backdropLocked: true,
			standardCommands: true,
			root: target.parentNode
		};

		let open = ( e ) => {

			let { dialog } = e;

			let imap = { fieldset: [ 'filter' ] };

			let items = {

				filter: {

					name: 'filter',
					type: 'bobber.labelList',
					controlType: filter.controlType ?? 'checkbox',
					dataAs: 'value',
					list: filter.list,
					pathData,
					presetPath: filter.presetPath,
					presetCount: filter.presetCount ?? true,
					actions: filter.actions,
					columns: filter.columns ?? 1,
					maxHeight: filter.maxHeight

				}

			};

			dialog.displayItems( items, opts, imap );

			dialog.contextIsolator = new ControlContextIsolator( dialog.controlsList, opts );

		};

		let confirm = ( e ) => {

			let { dialog } = e;

			e.preventStandard();

			dialog.contextIsolator.commit();

			let value = valueByPath.get( opts, pathData, [] );

			factories.filter.emitСhange( target, filter, value, context );

			dialog.close();

		};

		Dialog.show( dialogProp, { open, confirm } );

	},

	setChip( filter, target, context ){

		let { opts, prop, chip: { id: value = [] } } = context;

		let { controlType } = filter;

		/* Пока пробуем радиостиль переключения для checkbox тоже

		if( controlType == 'checkbox' ){

			let pathData = factories.filter.pathData( prop, filter );

			let data = valueByPath.get( opts, pathData, [] );

			value = toggleValueInChipList( value, data );

		}

		*/

		factories.filter.emitСhange( target, filter, value, context );

	},

	represent( filter, context ){

		let { prop, opts } = context;

		let pathData = factories.filter.pathData( prop, filter );

		let facetsStats = valueByPath.get( opts, prop.filters.pathStats, {} );

		let value = valueByPath.get( opts, pathData, [] );

		let valueList = Array.isArray( value ) ? value : [ value ];


		let handlers = {};

		handlers.chips = () => {

			let fragment = document.createDocumentFragment();

			let hasActive = false;

			for( let chip of filter.list ){

				let { id, title } = chip;

				let isActive = valueList.some( s => s === id );

				let chipStats = facetsStats?.[filter.key]?.[ id ];

				let button = document.createElement( 'button' );

				button.textContent = title;

				if( isActive ){

					hasActive = true;

					button.classList.add( 'active' );

				}

				if( chipStats ){

					button.insertAdjacentHTML( 'beforeend', `<span>${facetsStats[filter.key][id]}</span>` );

				}

				let displayChip = filter.useChips == 'all' || (  filter.useChips == 'selected' && isActive );

				if( displayChip || chipStats ){

					actionNodeRegistry.set( button, { name: 'setChipFilter', context: { ...context, chip } } );

					fragment.append( button );

				}

			}

			return hasActive ? fragment : '';

		}

		handlers.title = () => {

			let titleList = [];
 
			for( let id of valueList ){

				let item = filter.list?.find( s => s.id === id );

				if( item?.title ){

					titleList.push( item.title );

				}

			}

			return titleList.join(', ');

		}

		let handler = filter.useChips ? 'chips' : 'title';

		return handlers?.[ handler ]?.() || '';

	}

	/* Пример

		{
			key: 'status',
			title: "Статусы проекта",
			badge: 'Статусы',
			icon: 'bi-list-check',
			type: 'presetSet',
			controlType: 'checkbox', // checkbox, radio

			list: [
				{
					id: "new", 
					title: "Новый",
					set: { isStarted: false, isCompleted: false } 
				},
				{
					id: "work", 
					title: "В работе",
					set: [
						[
							{ _isGroup: 'OR' },
							{ isStarted: true },
							[ 'progress', '>', 0 ]
						],
						{ isCompleted: false },
						[ 'isStopped', "!=", 1 ]
					]
				},
				{
					id: "worked", 
					title: "Отработан", 
					set: { isCompleted: true } 
				},
				{
					id: "success", 
					title: "Завершен успешно", 
					set: { isCompleted: true, hasProblem: false } 
				},
				{
					id: "paused", 
					title: "Приостановлен", 
					set: { isStopped: true, isCompleted: false } 
				}
			],
			ifFilled: true
		}

	*/

};


document.addEventListener( 'click', e => {

	let button = e.target.closest( 'button, .state' );

	let detail = actionNodeRegistry.get( button );

	if( detail ){

		let { name, context } = detail;

		filterSortingStates?.[ name ]?.( button, context );

	}

});


let filterSortingStates = {

	attach( button, context ){

		/*

		let { section, prop, opts } = context;

		let { filters, sorts } = prop;

		//	section -> Нод, куда будут добавляться бейджики состояний <section class="entity-states">

		//	prop -> Объект в котором должны быть описаны фильтры и сортировка, у каждого филдьтра или сотрировки должен быть уникальный key валидный для имени свойства объекта

		//	opts -> Основной контекст

		*/

		actionNodeRegistry.set( button, { name: 'showMenu', context } );

	},

	showMenu( targetBtn, context ){

		let { prop, opts } = context;

		let { filters, sorts } = prop;

		let showMenu = false;

		let itemsMenu = [];

		let id = 0;

		let itemsRegistry = new Map();

		if( filters ){

			itemsMenu.push({
				title: "ФИЛЬТРЫ",
				type: 'header'
			});

			let items = filters.items ?? [];

			for( let filter of items ){

				addItemMenu( filter, 'filter' );

			}

		}

		if( sorts ){

			itemsMenu.push({
				title: "СОРТИРОВКА",
				type: 'header'
			});

			let items = sorts.items ?? [];

			for( let sort of items ){

				addItemMenu( sort, 'sort' );

			}

		}

		if( showMenu ){

			let { signal } = ContextMenu.show( { items: itemsMenu }, targetBtn );

			targetBtn.addEventListener( 'click', e => {

				let btn = e.target.closest( 'button' );

				if( !btn || !targetBtn.contains( btn ) ) return;

				let name = btn?.name;

				let item = itemsRegistry.get( name );

				if( item ){

					let { entityType, type } = item;

					let pascalType = camelToPascalStyle( type );

					factories?.[`${entityType}${pascalType}`]?.show?.( item, targetBtn, context );

				}

			}, { signal } );

		}

		function addItemMenu( elem, type ){

			id++;

			let name = `${type}${id}`;

			elem.entityType = type;

			itemsRegistry.set( name, elem );

			let { title } = elem;

			let item = { name, title, type: 'button' };

			if( 'icon' in  elem ){

				item.icon = elem.icon;

			}

			itemsMenu.push( item );

			showMenu = true;

		}

	},

	showFilter( targetBtn, context ){

		let filter = getFilterByContext( targetBtn, context );

		if( filter ){

			let pascalType = camelToPascalStyle( filter.type );

			factories?.[`filter${pascalType}`]?.show?.( filter, targetBtn, context );

		}

	},

	clearFilter( targetBtn, context ){

		let { prop, opts } = context;

		let { filters } = prop;


		let node = targetBtn.closest( '.state.filter' );

		if( !node ) return;

		let parentNode = node.parentNode;

		let key = node.dataset.for;



		let filter = filters.items.find( f => f.key === key );

		if( filter ){

			let pathData = factories.filter.pathData( prop, filter );

			valueByPath.remove( opts, pathData );

		}


		node.remove();


		EventHandlers.emit( parentNode, 'filter-changed', { filter } );

	},

	setChipFilter( targetBtn, context ){

		let filter = getFilterByContext( targetBtn, context );

		if( filter ){

			let pascalType = camelToPascalStyle( filter.type );

			factories?.[`filter${pascalType}`]?.setChip?.( filter, targetBtn, context );

		}

	},

	renderFilters( context ){

		let { filters, opts } = context.prop;

		for( let filter of filters.items ){

			factories.filter.render( context, filter );

		}

	}

};



bobber.eventHandlerTypes.register( 'filter-changed', e => { // Изменение фильтров

	let { currentTarget, target } = e;

	let element = target.closest( '[data-entity]' );

	let elem, name, type = 'filter-changed';

	if( element.matches( '[data-entity]' ) ){

		elem = 'entity';

		name = element?.dataset?.entity;

	}

	if( !name ) return;


	let command = `${elem}:${type}[${name}]`;

	return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

});




export default filterSortingStates;