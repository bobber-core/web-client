
// import filterSortingStates from '/lib/bobber/control/filterSorting/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { Dialog } from '/lib/bobber/control/dialog/index.js';

import { ContextMenu } from '/lib/bobber/control/contextMenu/index.js';

import { ControlContextIsolator } from '/lib/bobber/control/controlContextIsolator.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';



import sheet from './index.css' with { type: 'css' };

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

function bindAutoEnableUse( dialog, controlName ){

	let handlers = dialog.getParentEventHandlers( dialog.container );

	handlers.control( controlName, 'data-changed', ( el, ctx ) => {

		let ctrl = bobber.nodeContexter.get( el );

		if( ctx.originalEvent.detail.control !== ctrl ) return;

		let useSwitch = dialog.controlsList.find( c => c.prop.name === 'use' );

		if( useSwitch && useSwitch.dataValue !== true ){

			useSwitch.setDataValue( true, true );

		}

	}, dialog, 'Dialog:bindAutoEnableUse' );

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

		span.setAttribute( 'tabindex', "0" );

		actionNodeRegistry.set( span, { name: 'showFilter', context } );


		let toggleBtn = document.createElement( 'button' );

		toggleBtn.type = 'button';

		toggleBtn.dataset.role = 'toggle-use';

		toggleBtn.setAttribute( 'title', 'Включить / выключить фильтр' );

		span.append( toggleBtn );

		actionNodeRegistry.set( toggleBtn, { name: 'toggleUseFilter', context } );


		let button = document.createElement( 'button' );

		button.type = 'button';

		button.dataset.role = 'clear';

		button.setAttribute( 'title', 'Сбросить фильтр' );

		button.insertAdjacentHTML( 'beforeend', '<i class="bi bi-x"></i>' );

		span.append( button );

		actionNodeRegistry.set( button, { name: 'clearFilter', context } );


		return span;

	},

	getState( prop, opts, filter ){

		let states = valueByPath.get( opts, prop.filters.pathData, {} );

		let raw = states?.[ filter.key ];

		if( raw === undefined ) return {};

		if( !core.isObject( raw ) ){

			return { value: raw, use: true };

		}

		return raw;

	},

	pathState( prop, filter ){

		return `${prop.filters.pathData}.${filter.key}`;

	},

	initDialog( dialog, prop, opts, filter, valueControlName ){

		let pathState = factories.filter.pathState( prop, filter );

		let state = valueByPath.get( opts, pathState );

		if( state !== undefined && !core.isObject( state ) ){

			valueByPath.set( opts, pathState, { value: state, use: true } );

		}

		dialog.contextIsolator = new ControlContextIsolator( dialog.controlsList, opts );

		if( !state ){

			valueByPath.set( dialog.contextIsolator.shOpts, `${pathState}.use`, true );

			let useSwitch = dialog.controlsList.find( c => c.prop.name === 'use' );

			useSwitch?.setDataValue?.( true, true );

		}

		bindAutoEnableUse( dialog, valueControlName );

	},

	render( context, filter ){

		let { section, prop, opts } = context;

		if( !section ) return;

		let { key, badge } = filter;

		let node = section.querySelector( `[data-for="${key}"]` );

		let { value, use } = factories.filter.getState( prop, opts, filter );

		let represent;

		{ // Получение значения

			let pascalType = camelToPascalStyle( filter.type );

			represent = factories?.[`filter${pascalType}`]?.represent?.( filter, context, value );

		}

		{ // Подготовка нод

			if( !represent ){ // Удаляем

				node?.remove();

				return;

			} else

			if( node ){ // Обновляем

				let clearBtn = node.querySelector( 'button[data-role="clear"]' );

				node.querySelectorAll( 'span.title, div.chips' ).forEach( s => s.remove() );

				if( clearBtn ){

					node.append( clearBtn );

				}

			} else { // Создаём новый

				node = factories.filter.buildFilterNode( context, key );

				section.append( node );

			}

			node.classList.toggle( 'is-disabled', !use );

		}

		{ // Установка значения

			let toggleBtn = node.querySelector( 'button[data-role="toggle-use"]' );

			let span = document.createElement( 'span' );

			span.className = 'title';

			span.textContent = `${badge}:`;

			if( toggleBtn ){

				toggleBtn.insertAdjacentElement( 'afterend', span );

			} else {

				node.prepend( span );

			}


			let div = document.createElement( 'div' );

			div.className = 'chips';

			span.insertAdjacentElement( 'afterend', div );

			if( typeof represent == 'string' || Array.isArray( represent ) ){

				let values = Array.isArray( represent ) ? represent : [ represent ];

				for( let val of values ){

					let chip = document.createElement( 'span' );

					chip.className = 'chip-value';

					chip.textContent = val;

					div.append( chip );

				}

			} else { // fragment

				div.append( represent );

			}


			let clearBtn = node.querySelector( 'button[data-role="clear"]' );

			if( clearBtn ){

				div.append( clearBtn );

			}

		}

	},

	emitChange( target, filter, state, context ){

		let { prop, opts, section } = context;

		let pathState = factories.filter.pathState( prop, filter );

		let { value, use = true } = state ?? {};

		if( core.isEmpty( value ) ){

			valueByPath.remove( opts, pathState );

		} else {

			valueByPath.set( opts, pathState, { value, use } );

		}

		factories.filter.render( context, filter );

		EventHandlers.emit( section ?? target, 'filter-changed', { filter, value, use } );

	}


};

factories[ 'filterSearch' ] = {

	show( filter, target, context ){

		let { prop, opts } = context;

		let pascalKey = camelToPascalStyle( filter.key );

		let pathState = factories.filter.pathState( prop, filter );

		let dialogProp = {
			id: `dialogFilterSearch${pascalKey}`,
			title: filter.title,
			backdropLocked: true,
			standardCommands: true,
			root: target.parentNode
		};

		let open = ( e ) => {

			let { dialog } = e;

			let imap = { fieldset: [ 'use', 'value' ] };

			let items = {

				use: {
					name: 'use',
					type: 'bobber.booleanSwitch',
					style: 'switch',
					title: 'Использовать фильтр',
					pathData: `${pathState}.use`
				},

				value: {
					name: 'value',
					type: 'bobber.input',
					placeholder: 'Введите текст для поиска',
					buttons: { clear: true },
					pathData: `${pathState}.value`
				}

			};

			dialog.displayItems( items, opts, imap );

			factories.filter.initDialog( dialog, prop, opts, filter, 'value' );

			let valueCtrl = dialog.controlsList.find( c => c.prop.name === 'value' );

			valueCtrl?.wait?.controlReady?.callWhenReady?.( ctrl => ctrl?.focus?.() );

			let handlers = dialog.getParentEventHandlers( dialog.container );

			handlers.control( 'value', 'data-changed', ( el, ctx ) => {

				if( ctx.originalEvent.detail.control !== valueCtrl ) return;

				if( ctx.originalEvent.detail.reason === 'pressEnter' ){

					dialog.confirm( 'pressEnter', valueCtrl, ctx.originalEvent );

				}

			}, dialog, 'Dialog:filterSearch' );

		};

		let confirm = ( e ) => {

			let { dialog } = e;

			e.preventStandard();

			dialog.contextIsolator.commit();

			let { value = '', use = true } = factories.filter.getState( prop, opts, filter );

			factories.filter.emitChange( target, filter, { value: value.trim(), use }, context );

			dialog.close();

		};

		Dialog.show( dialogProp, { open, confirm } );

	},

	represent( filter, context, value = '' ){

		return value;

	}

};

factories[ 'filterLabelList' ] = {

	show( filter, target, context ){

		let { prop, opts } = context;

		let pascalKey = camelToPascalStyle( filter.key );

		let pathState = factories.filter.pathState( prop, filter );

		let dialogProp = {
			id: `dialogFilterLabelList${pascalKey}`,
			title: filter.title,
			backdropLocked: true,
			standardCommands: true,
			root: target.parentNode
		};

		let open = ( e ) => {

			let { dialog } = e;

			let imap = { fieldset: [ 'use', 'filter' ] };

			let items = {

				use: {
					name: 'use',
					type: 'bobber.booleanSwitch',
					style: 'switch',
					labelPosition: 'right',
					title: 'Использовать фильтр',
					pathData: `${pathState}.use`
				},

				filter: {
					name: 'filter',
					type: 'bobber.labelList',
					controlType: filter.controlType ?? 'checkbox',
					dataAs: filter.dataAs ?? 'value',
					pathList: filter.pathList,
					pathData: `${pathState}.value`,
					presetPath: filter.presetPath,
					presetCount: filter.presetCount ?? true,
					actions: filter.actions,
					columns: filter.columns ?? 'auto',
					maxHeight: filter.maxHeight
				}

			};

			dialog.displayItems( items, opts, imap );

			factories.filter.initDialog( dialog, prop, opts, filter, 'filter' );

		};

		let confirm = ( e ) => {

			let { dialog } = e;

			e.preventStandard();

			dialog.contextIsolator.commit();

			let { value = [], use = true } = factories.filter.getState( prop, opts, filter );

			factories.filter.emitChange( target, filter, { value, use }, context );

			dialog.close();

		};

		Dialog.show( dialogProp, { open, confirm } );

	},

	represent( filter, context, value = '' ){

		let { opts } = context;

		let { pathList } = filter;

		let list = valueByPath.get( opts, pathList, [] );

		let valueList = Array.isArray( value ) ? value : [ value ];

		let titleList = [];

		for( let s of valueList ){

			if( core.isObject( s ) ){

				if( s.title ){

					titleList.push( s.title );

				} else {

					continue;

				}

			} else

			if( filter?.dataAs == 'title' ){

				if( core.isFilled( s ) ) titleList.push( s );

			} else { // value

				let ref = list.find( f => f.id === s );

				if( ref?.title ){

					titleList.push( ref.title );

				}

			}

		}

		return titleList.length ? titleList : '';

	}

};

factories[ 'filterPresetSet' ] = {

	show( filter, target, context ){

		let { prop, opts } = context;

		let pascalKey = camelToPascalStyle( filter.key );

		let pathState = factories.filter.pathState( prop, filter );

		let dialogProp = {
			id: `dialogFilterPresetSet${pascalKey}`,
			title: filter.title,
			backdropLocked: true,
			standardCommands: true,
			root: target.parentNode
		};

		let open = ( e ) => {

			let { dialog } = e;

			let imap = { fieldset: [ 'use', 'filter' ] };

			let items = {

				use: {
					name: 'use',
					type: 'bobber.booleanSwitch',
					style: 'switch',
					labelPosition: 'right',
					title: 'Использовать фильтр',
					pathData: `${pathState}.use`
				},

				filter: {
					name: 'filter',
					type: 'bobber.labelList',
					controlType: filter.controlType ?? 'checkbox',
					dataAs: 'value',
					list: filter.list,
					pathData: `${pathState}.value`,
					presetPath: filter.presetPath,
					presetCount: filter.presetCount ?? true,
					actions: filter.actions,
					columns: filter.columns ?? 1,
					maxHeight: filter.maxHeight
				}

			};

			dialog.displayItems( items, opts, imap );

			factories.filter.initDialog( dialog, prop, opts, filter, 'filter' );

		};

		let confirm = ( e ) => {

			let { dialog } = e;

			e.preventStandard();

			dialog.contextIsolator.commit();

			let { value = [], use = true } = factories.filter.getState( prop, opts, filter );

			factories.filter.emitChange( target, filter, { value, use }, context );

			dialog.close();

		};

		Dialog.show( dialogProp, { open, confirm } );

	},

	setChip( filter, target, context ){

		let { chip: { id: value = [] } } = context;

		factories.filter.emitChange( target, filter, { value, use: true }, context );

	},

	represent( filter, context, value = [] ){

		let { prop, opts } = context;

		let facetsStats = valueByPath.get( opts, prop.filters.pathStats, {} );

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

				let displayChip = filter.useChips == 'all' || ( filter.useChips == 'selected' && isActive );

				if( displayChip || chipStats ){

					actionNodeRegistry.set( button, { name: 'setChipFilter', context: { ...context, chip } } );

					fragment.append( button );

				}

			}

			return hasActive ? fragment : '';

		};

		handlers.title = () => {

			let titleList = [];

			for( let id of valueList ){

				let item = filter.list?.find( s => s.id === id );

				if( item?.title ){

					titleList.push( item.title );

				}

			}

			return titleList.join( ', ' );

		};

		let handler = filter.useChips ? 'chips' : 'title';

		return handlers?.[ handler ]?.() || '';

	}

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

	toggleUseFilter( targetBtn, context ){

		let { prop, opts } = context;

		let filter = getFilterByContext( targetBtn, context );

		if( !filter ) return;

		let { value, use } = factories.filter.getState( prop, opts, filter );

		factories.filter.emitChange( targetBtn, filter, { value, use: !use }, context );

	},

	clearFilter( targetBtn, context ){

		let { prop, opts } = context;

		let node = targetBtn.closest( '.state.filter' );

		if( !node ) return;

		let parentNode = node.parentNode;

		let filter = getFilterByContext( targetBtn, context );

		if( filter ){

			let pathState = factories.filter.pathState( prop, filter );

			valueByPath.remove( opts, pathState );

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

		let { prop, opts } = context;

		let { filters } = prop;

		let states = valueByPath.get( opts, filters.pathData, {} );

		let renderedKeys = new Set();

		for( let key of Object.keys( states ) ){

			let filter = filters.items.find( f => f.key === key );

			if( filter ){

				factories.filter.render( context, filter );

				renderedKeys.add( key );

			}

		}

		for( let filter of filters.items ){

			if( !renderedKeys.has( filter.key ) ){

				factories.filter.render( context, filter );

			}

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


/* Описание, Примеры, Examples

	=============================================================================
	МОДУЛЬ: filterSortingStates (Движок фильтрации, модальных диалогов и плашек состояний)
	=============================================================================

	Назначение:
	1. Открывает контекстное меню выбора фильтров при клике на кнопку фильтрации (`attach`).
	2. Показывает модальные окна ввода/выбора значений на базе нативных контролов `bobber` (`bobber.input`, `bobber.labelList`).
	3. Рендерит активные плашки и интерактивные чипсы состояний в контейнер `` (`renderFilters`).
	4. Генерирует делегированное событие `entity:filter-changed[entityName]`.


	=============================================================================
	1. Полная конфигурация filters и sorts в prop сущности / списка
	=============================================================================

	filters: {

		pathData: 'data.todo.filters.states',		// -> Путь в opts с картой состояний `{ [filter.key]: { value, use } }` в порядке добавления
		pathStats: 'data.todo.filters.stats',		// -> Путь в opts с фасетными счётчиками для `presetSet` (формат: `{ [filterKey]: { [presetId]: count } }`)

		items: [

			// -----------------------------------------------------------------
			// Вариант 1.1: Текстовый поиск (type: 'search')
			// Открывает Dialog.prompt со строковым полем ввода.
			// Слова, разделённые пробелом, ищутся по логике AND; разные поля в `fields` — по OR.
			// -----------------------------------------------------------------
			{
				key: 'search',						// -> Уникальный ключ фильтра (имя свойства в `pathData`)
				title: 'Поиск по тексту',			// -> Заголовок пункта меню и модального окна
				badge: 'Поиск',						// -> Подпись на плашке активного фильтра в `.entity-states`
				icon: 'bi-search',					// -> Иконка в меню выбора фильтров
				type: 'search',						// -> Тип фильтра
				fields: 'title, tasks[{title}]',	// -> Поля поиска (поддерживает DSL: `col`, `arr[]`, `obj{k}`, `arr[{k}]`)
				ifFilled: true						// -> Не применять фильтр, если значение пустое (`''`, `null`, `[]`)
			},

			// -----------------------------------------------------------------
			// Вариант 1.2: Выбор из справочника / списка (type: 'labelList')
			// Открывает модальный Dialog с `bobber.labelList` и `ControlContextIsolator`.
			// -----------------------------------------------------------------
			{
				key: 'tags',
				title: 'Фильтр по тегам',
				badge: 'Теги',
				icon: 'bi-tags',
				type: 'labelList',					// -> Тип фильтра: множественный или одиночный выбор из списка
				controlType: 'checkbox',			// -> Варианты: 'checkbox' | 'radio'. default: 'checkbox'
				comparison: '=',					// -> Оператор сравнения: '=' | '!=' | '<' | '>' | '<=' | '>='. default: '='
				fields: 'tags[]',					// -> Поле сущности (здесь плоский массив строк/чисел)
				pathList: 'enums.tags',				// -> Путь к справочнику элементов `{ id, title, ... }` в opts
				dataAs: 'title',					// -> Что писать в значение фильтра: 'value' (id) | 'title'. default: 'value'
				presetPath: undefined,				// -> Необязательное поле группировки пресетов внутри `bobber.labelList`
				presetCount: true,					// -> Показывать счётчики на чипсах пресетов в модалке. default: true
				actions: {							// -> Кнопки массовых действий в модалке
					selectAll: true,
					clearAll: true
				},
				columns: 'auto',					// -> Количество колонок списка в модалке. default: 'auto'
				maxHeight: undefined,				// -> Максимальная высота списка в px (включает скролл)
				ifFilled: true
			},

			// -----------------------------------------------------------------
			// Вариант 1.3: Набор пресетов со сложными условиями (type: 'presetSet')
			// Поддерживает декларативные правила `AND` / `OR`, инлайн-чипсы и фасетные счётчики.
			// -----------------------------------------------------------------
			{
				key: 'status',
				title: 'Статусы проекта',
				badge: 'Статусы',
				icon: 'bi-list-check',
				type: 'presetSet',					// -> Тип фильтра: набор пресетов с правилами `set`
				controlType: 'checkbox',			// -> Варианты: 'checkbox' | 'radio'. default: 'checkbox'
				useChips: 'selected',				// -> Режим чипсов в `.entity-states`: 'all' (все) | 'selected' (выбранные и с > 0 совпадений) | false (текстом)
				columns: 1,							// -> Количество колонок в диалоге. default: 1
				list: [
					{
						id: 'new',					// -> Идентификатор пресета (сохраняется в `pathData`)
						title: 'Новый',				// -> Отображаемое название пресета
						set: {						// -> Плоский объект: все условия объединяются через AND
							isStarted: false,
							isCompleted: false,
							isStopped: false
						}
					},
					{
						id: 'work',
						title: 'В работе',
						set: [						// -> Массив условий (по умолчанию AND; `{ _isGroup: 'OR' }` переключает группу в OR)
							[
								{ _isGroup: 'OR' },
								{ isStarted: true },
								[ 'progress', '>', 0 ]	// -> Тройка `[ поле, оператор, значение ]`
							],
							{ isCompleted: false },
							[ 'isStopped', '!=', 1 ]
						]
					},
					{
						id: 'success',
						title: 'Завершен успешно',
						set: { isCompleted: true, hasProblem: false }
					}
				],
				ifFilled: true
			}

		]

	},

	sorts: {
		default: 'name',							// -> Ключ сортировки по умолчанию
		pathData: 'data.todo.sorts',				// -> Путь в opts для хранения текущей сортировки
		items: [
			{
				key: 'name',
				title: 'По наименованию',
				icon: 'bi-sort-down-alt',
				fields: 'title, '
			},
			{
				key: 'prty',
				title: 'По приоритету',
				icon: 'bi-sort-down-alt',
				fields: 'priority, '
			}
		]
	}


	=============================================================================
	2. Подключение UI-оркестратора к кнопке и секции состояний
	=============================================================================

	import filterSortingStates from '/lib/bobber/control/filterSorting/index.js';

	let button = toolbar.querySelector( 'button[name="projects-filtsort"]' );
	let section = container.querySelector( ':scope > .entity-states' );

	let context = { section, prop, opts };

	// 1. Привязываем открытие меню фильтров к кнопке
	filterSortingStates.attach( button, context );

	// 2. Отрисовываем плашки активных фильтров (например, после гидратации UI-стейтов)
	filterSortingStates.renderFilters( context );

	// 3. Подписываемся на событие изменения фильтров на корневом [data-entity]
	handlers.entity( 'todo-list', 'filter-changed', ( entity, ctx ) => {

		let { filter, value } = ctx.originalEvent.detail;

		// Обновляем список и сохраняем состояние фильтров
		refreshList();

	}, this, scopeNameClass );


	=============================================================================
	3. Фильтрация списка в памяти (objectMatchHelper)
	=============================================================================

	import objectMatchHelper from '/lib/bobber/control/filterSorting/objectMatchHelper.js';

	// Проверка одного объекта на соответствие всем активным фильтрам
	let visibleItems = allItems.filter( item => {
		return objectMatchHelper.isFilterListMatch( prop.filters, opts, item );
	});

	// Пересчёт фасетных счётчиков для пресетов (presetSet)
	let stats = {};
	for( let filter of prop.filters.items ){
		let facet = objectMatchHelper.getStatsFilterFacets( filter, prop.filters, opts, allItems );
		if( facet ) stats[ filter.key ] = facet;
	}
	valueByPath.set( opts, prop.filters.pathStats, stats );


	=============================================================================
	4. Генерация SQL WHERE для SQLite / OPFS (SQLiteWhereHelper)
	=============================================================================

	import SQLiteWhereHelper from '/lib/bobber/control/filterSorting/SQLiteWhereHelper.js';

	let whereParts = [];
	let bind = [];
	let states = valueByPath.get( opts, prop.filters.pathData, {} );

	for( let filter of prop.filters.items ){

		let { value, use } = states?.[ filter.key ] ?? {};
		if( !use ) continue;

		let conditions = SQLiteWhereHelper.getConditions( filter, value, bind );
		if( conditions.length ){
			whereParts.push( ...conditions );
		}

	}

	let whereSql = whereParts.length ? `WHERE ${whereParts.join( ' AND ' )}` : '';
	let sql = `SELECT * FROM projects ${whereSql}`;

	// Генерация запроса для подсчёта фасетной статистики пресетов в SQLite
	let presetFilter = prop.filters.items.find( f => f.type === 'presetSet' );
	let { query, bind: countBind } = SQLiteWhereHelper.getPresetSetCountsQuery(
		presetFilter,
		prop.filters,
		opts,
		'projects'
	);

*/