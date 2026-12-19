// import { Toolbar } from '/lib/bobber/control/atoms/toolbar/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { ContextMenu } from '/lib/bobber/control/contextMenu/index.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


const BUTTON_PRESETS = Object.freeze( {

		add: {

			role: 'add',

			icon: 'glyphicon-plus',

			title: 'Добавить',

			layout: 'link',

			align: 'left',

			placement: 'main'

		},

		filtsort: {

			role: 'filtsort',

			icon: 'bi-filter',

			title: 'Фильтры',

			tooltip: 'Фильтры и сортировка',

			align: 'right',

			placement: 'auto'

		},

		edit: {

			role: 'toggle-edit',

			mode: 'edit',

			icon: 'glyphicon-pencil',

			title: 'Редактировать',

			tooltip: 'Редактировать записи',

			align: 'right',

			placement: 'auto'

		},

		move: {

			role: 'toggle-move',

			mode: 'move',

			icon: 'glyphicon-sort',

			title: 'Переместить',

			tooltip: 'Переместить строки',

			align: 'right',

			placement: 'auto'

		},

		delete: {

			role: 'toggle-delete',

			mode: 'delete',

			icon: 'glyphicon-trash',

			title: 'Удалить',

			tooltip: 'Удалить строки',

			align: 'right',

			placement: 'auto'

		},

		setting: {

			role: 'setting',

			icon: 'bi-sliders',

			title: 'Настройки',

			tooltip: 'Настройки',

			align: 'right',

			placement: 'auto'

		},

		actions: {

			role: 'actions',

			icon: 'bi-three-dots-vertical',

			tooltip: 'Действия',

			layout: 'icon',

			align: 'right',

			placement: 'main'

		}

} );


class Toolbar {

	owner = null;

	config = {};

	entries = [];

	groups = new Map();

	nodes = {

		toolbar: null,

		left: null,

		right: null,

		actionsBtn: null,

		skeleton: null

	};

	#resizeObserver = null;

	#activeMenu = null;

	#isCalculating = false;

	constructor( owner, config = {} ){

		this.owner = owner;

		this.config = core.isObject( config ) ? config : {};

	}

	#normalizeButton( key, rawVal, group = null )
	{

		let preset = BUTTON_PRESETS[ key ] ?? {};

		let item = core.isObject( rawVal ) ? { ...preset, ...rawVal } : { ...preset };

		item.key = key;

		item.role ??= key;

		item.value ??= item.mode ?? key;

		item.align = group ? 'right' : ( item.align ?? 'right' );

		item.placement ??= item.align === 'left' ? 'main' : 'auto';

		item.layout ??= item.title ? 'link' : 'icon';

		item.group = group;

		item.node = null;

		item.overflowed = false;

		return item;

	}

	#resolveEntries()
	{

		this.entries = [];

		this.groups.clear();

		for( let [ key, rawVal ] of Object.entries( this.config ) ){

			if( !rawVal || key === 'actions' ) continue;

			let isGroup = core.isObject( rawVal ) && ( rawVal.type === 'radio' || rawVal.type === 'checkbox' ) && core.isObject( rawVal.items );

			if( isGroup ){

				let group = {

					key,

					type: rawVal.type,

					allowEmpty: rawVal.allowEmpty ?? ( rawVal.type === 'radio' ),

					groupTitle: rawVal.groupTitle ?? rawVal.title ?? '',

					value: rawVal.type === 'checkbox'

					? new Set( Array.isArray( rawVal.value ) ? rawVal.value : [] )

					: ( rawVal.value ?? '' ),

					items: []

				};

				for( let [ itemKey, itemRaw ] of Object.entries( rawVal.items ) ){

					if( !itemRaw ) continue;

					let entry = this.#normalizeButton( itemKey, itemRaw, group );

					group.items.push( entry );

					this.entries.push( entry );

				}

				if( group.items.length ){

					this.groups.set( key, group );

				}

			} else {

				let entry = this.#normalizeButton( key, rawVal, null );

				this.entries.push( entry );

			}

		}

		// Совместимость со старым плоским конфигом edit / move / delete

		if( !this.groups.has( 'actionMode' ) ){

			let legacyModes = this.entries.filter( e => !e.group && [ 'edit', 'move', 'delete' ].includes( e.key ) );

			if( legacyModes.length > 1 ){

				let group = {

					key: 'actionMode',

					type: 'radio',

					allowEmpty: true,

					groupTitle: 'Режимы',

					value: '',

					items: legacyModes

				};

				legacyModes.forEach( e => {

						e.group = group;

						e.value ??= e.mode ?? e.key;

				} );

				this.groups.set( 'actionMode', group );

			}

		}

	}

	#isEntryChecked( entry )
	{

		let { group } = entry;

		if( !group ) return Boolean( entry.check );

		if( group.type === 'checkbox' ){

			return group.value.has( entry.value );

		}

		return group.value === entry.value;

	}

	#buildButtonNode( entry )
	{

		let config = {

			...entry,

			check: this.#isEntryChecked( entry )

		};

		let btn = controlCore.buildControlButton( config, this.owner );

		btn.dataset.key = entry.key;

		if( entry.group ){

			btn.dataset.group = entry.group.key;

		}

		entry.node = btn;

		return btn;

	}

	buildNode(){

		this.#resolveEntries();

		let hasMenuActions = Boolean( this.config.actions ) || this.entries.some( e => e.placement === 'menu' || e.placement === 'auto' );

		if( !this.entries.length && !hasMenuActions ) return null;

		let toolbar = this.nodes.toolbar = controlCore.buildControlArea( 'toolbar', 'div', this.owner );

		let leftGroup = this.nodes.left = controlCore.buildControlArea( 'button-group', 'div' );

		let rightGroup = this.nodes.right = controlCore.buildControlArea( 'button-group', 'div' );

		leftGroup.dataset.align = 'left';

		rightGroup.dataset.align = 'right';

		for( let entry of this.entries ){

			if( entry.placement === 'menu' ) continue;

			let btnNode = this.#buildButtonNode( entry );

			if( entry.align === 'left' ){

				leftGroup.append( btnNode );

			} else {

				rightGroup.append( btnNode );

			}

		}

		if( hasMenuActions ){

			let actionsPreset = core.isObject( this.config.actions )

			? { ...BUTTON_PRESETS.actions, ...this.config.actions }

			: { ...BUTTON_PRESETS.actions };

			let actionsBtn = this.nodes.actionsBtn = controlCore.buildControlButton( actionsPreset, this.owner );

			actionsBtn.dataset.key = 'actions';

			rightGroup.append( actionsBtn );

		}

		toolbar.append( leftGroup, rightGroup );

		this.#bindEvents();

		this.#syncAllGroupStates();

		this.toggleSkeletonState( true );

		this.#initLayoutObserver();

		return toolbar;

	}

	#bindEvents()
	{

		let { toolbar } = this.nodes;

		if( !toolbar ) return;

		let { signal } = bobber.abortController.registerNode( toolbar );

		toolbar.addEventListener( 'click', e => {

				if( e.target.closest( '.context-menu' ) ) return;

				let btn = e.target.closest( 'button' );

				if( !btn || !toolbar.contains( btn ) ) return;

				let key = btn.dataset.key;

				if( key === 'actions' ){

					e.stopPropagation();

					this.openActionsMenu( btn );

					return;

				}

				let entry = this.entries.find( item => item.key === key );

				if( entry?.group ){

					this.#handleEntryActivate( entry, e );

				}

			}, { signal } );

	}

	#handleEntryActivate( entry, originalEvent = null )
	{

		let { group } = entry;

		if( !group ) return;

		let prevValue = this.getValue( group.key );

		if( group.type === 'checkbox' ){

			if( group.value.has( entry.value ) ){

				group.value.delete( entry.value );

			} else {

				group.value.add( entry.value );

			}

		} else {

			if( group.value === entry.value && group.allowEmpty ){

				group.value = '';

			} else {

				group.value = entry.value;

			}

		}

		this.#syncGroupState( group );

		let nextValue = this.getValue( group.key );

	}

	#syncGroupState( group )
	{

		for( let item of group.items ){

			let checked = this.#isEntryChecked( item );

			item.check = checked;

			if( item.node ){

				item.node.classList.toggle( 'active', checked );

			}

		}

	}

	#syncAllGroupStates()
	{

		for( let group of this.groups.values() ){

			this.#syncGroupState( group );

		}

	}

	#initLayoutObserver()
	{

		let { toolbar } = this.nodes;

		if( !toolbar ) return;

		this.#resizeObserver?.disconnect?.();

		this.#resizeObserver = new ResizeObserver( () => {

			if( this.#activeMenu ){

				this.closeActionsMenu();

			}

			this.recalculateLayout();

		} );


		this.#resizeObserver.observe( toolbar );

		let finishInitial = () => {

			if( !this.nodes.toolbar ) return;

			this.recalculateLayout();

			this.toggleSkeletonState( false );

		};

		if( document.fonts?.ready ){

			document.fonts.ready.then( () => requestAnimationFrame( finishInitial ) );

		} else {

			requestAnimationFrame( finishInitial );

		}

	}

	recalculateLayout(){

		let { toolbar, left, right, actionsBtn } = this.nodes;

		if( !toolbar || !right || this.#isCalculating ) return;

		if( !toolbar.isConnected || toolbar.offsetWidth === 0 ) return;

		this.#isCalculating = true;

		try {

			let rightEntries = this.entries.filter( e => e.align !== 'left' && e.placement !== 'menu' && e.node );

			let hasFixedMenuItems = this.entries.some( e => e.placement === 'menu' );

			// 1. Временно показываем все кнопки правой группы и кнопку меню для точного замера

			for( let entry of rightEntries ){

				entry.overflowed = false;

				entry.node.classList.remove( 'is-overflowed' );

			}

			if( actionsBtn ){

				actionsBtn.classList.remove( 'hidden' );

			}

			let toolbarStyle = getComputedStyle( toolbar );

			let rightStyle = getComputedStyle( right );

			let padX = ( parseFloat( toolbarStyle.paddingLeft ) || 0 ) + ( parseFloat( toolbarStyle.paddingRight ) || 0 );

			let mainGap = parseFloat( toolbarStyle.columnGap || toolbarStyle.gap ) || 0;

			let rightGap = parseFloat( rightStyle.columnGap || rightStyle.gap ) || 0;

			let leftWidth = left?.offsetWidth ?? 0;

			let actionsWidth = actionsBtn ? ( actionsBtn.offsetWidth + rightGap ) : 0;

			let availableForRight = toolbar.clientWidth - padX - leftWidth - ( leftWidth > 0 ? mainGap : 0 );

			// 2. Считаем ширину обязательных кнопок (placement: 'main')

			let fixedEntries = rightEntries.filter( e => e.placement === 'main' );

			let autoEntries = rightEntries.filter( e => e.placement === 'auto' );

			let usedWidth = 0;

			fixedEntries.forEach( ( entry, idx ) => {

					usedWidth += entry.node.offsetWidth + ( idx > 0 ? rightGap : 0 );

			} );

			// 3. Проверяем слева направо, какие auto-кнопки влезают

			let overflowCount = 0;

			for( let i = 0; i < autoEntries.length; i++ ){

				let entry = autoEntries[ i ];

				let btnWidth = entry.node.offsetWidth + ( usedWidth > 0 ? rightGap : 0 );

				let hasRemainingAuto = i < autoEntries.length - 1;

				let reserveMenu = ( hasFixedMenuItems || overflowCount > 0 || hasRemainingAuto ) ? actionsWidth : 0;

				// Сначала пробуем уместить вообще без кнопки меню, если это последний элемент и нет пунктов 'menu'

				if( !hasFixedMenuItems && overflowCount === 0 && !hasRemainingAuto ){

					if( usedWidth + btnWidth <= availableForRight ){

						usedWidth += btnWidth;

						continue;

					}

				}

				if( usedWidth + btnWidth + reserveMenu <= availableForRight ){

					usedWidth += btnWidth;

				} else {

					entry.overflowed = true;

					entry.node.classList.add( 'is-overflowed' );

					overflowCount++;

				}

			}

			// 4. Показываем или скрываем кнопку доп. меню

			if( actionsBtn ){

				let needMenu = hasFixedMenuItems || overflowCount > 0;

				actionsBtn.classList.toggle( 'hidden', !needMenu );

			}

		} finally {

			this.#isCalculating = false;

		}

	}

	#buildMenuItems()
	{

		let menuEntries = this.entries.filter( e => e.placement === 'menu' || e.overflowed );

		if( !menuEntries.length ) return [];

		let items = [];

		let lastGroupKey = null;

		for( let entry of menuEntries ){

			let currentGroupKey = entry.group?.key ?? null;

			if( currentGroupKey !== lastGroupKey ){

				if( items.length > 0 ){

					items.push( { type: 'divider' } );

				}

				if( entry.group?.groupTitle ){

					items.push( {
						type: 'header',
						title: entry.group.groupTitle
					} );

				}

				lastGroupKey = currentGroupKey;

			}

			let menuItem = {
				name: entry.name,
				role: entry.role,
				mode: entry.mode,
				title: entry.title || entry.tooltip || entry.key,
				icon: entry.icon,
				value: entry.value,
				check: this.#isEntryChecked( entry ),
				handler: e => {

					if( entry.group ){

						this.#handleEntryActivate( entry, e );

					}

				}
			};

			if( entry.group ){

				if( entry.group.type === 'checkbox' ){

					menuItem.useCheck = true;

				} else {

					menuItem.radioGroup = entry.group.key;
					menuItem.allowEmpty = entry.group.allowEmpty;

				}

			}


			items.push( menuItem );

		}

		return items;

	}

	closeActionsMenu(){

		if( this.#activeMenu?.menu?.container?.isConnected ){

			this.#activeMenu.menu.container.hidePopover?.();

		}

		this.#activeMenu = null;

	}

	openActionsMenu( anchorBtn = this.nodes.actionsBtn, customItems = null ){

		let items = Array.isArray( customItems ) ? customItems : this.#buildMenuItems();

		if( !anchorBtn || !items.length ) return null;

		this.closeActionsMenu();

		this.#activeMenu = ContextMenu.show({
			items
		}, anchorBtn );

		return this.#activeMenu;

	}


	getValue( groupKey ){

		let group = this.groups.get( groupKey );

		if( !group ) return undefined;

		if( group.type === 'checkbox' ){

			return Array.from( group.value );

		}

		return group.value;

	}

	setValue( groupKey, value ){

		let group = this.groups.get( groupKey );

		if( !group ) return;

		if( group.type === 'checkbox' ){

			group.value = new Set( Array.isArray( value ) ? value : [] );

		} else {

			group.value = value ?? '';

		}

		this.#syncGroupState( group );

	}

	setActiveMode( mode = '' ){

		if( this.groups.has( 'actionMode' ) ){

			this.setValue( 'actionMode', mode );

			return;

		}

		let { toolbar } = this.nodes;

		if( !toolbar ) return;

		toolbar.querySelectorAll( 'button.active' ).forEach( btn => btn.classList.remove( 'active' ) );

		if( mode ){

			toolbar.querySelector( `button[ data-mode="${mode}" ], button[ data-role="toggle-${mode}" ]` )?.classList.add( 'active' );

		}

	}

	setBadge( key, value ){

		let entry = this.entries.find( item => item.key === key );

		if( entry ) entry.badge = value;

		let btn = entry?.node ?? this.nodes.toolbar?.querySelector( `button[ data-key="${key}" ]` );

		if( !btn ) return;

		let badgeNode = btn.querySelector( ':scope > .badge' );

		if( value === undefined || value === null || value === '' ){

			badgeNode?.remove();

			this.recalculateLayout();

			return;

		}

		if( !badgeNode ){

			badgeNode = document.createElement( 'span' );

			badgeNode.className = 'badge';

			btn.append( badgeNode );

		}

		badgeNode.textContent = value;

		this.recalculateLayout();

	}

	toggleSkeletonState( show ){

		let { toolbar, skeleton } = this.nodes;

		if( !toolbar ) return;

		if( show ){

			toolbar.classList.add( 'is-loading' );

			if( !skeleton ){

				let skeletonNode = this.nodes.skeleton = controlCore.buildControlArea( 'skeleton', 'div' );

				toolbar.append( skeletonNode );

			}

		} else {

			toolbar.classList.remove( 'is-loading' );

			this.nodes.skeleton?.remove?.();

			this.nodes.skeleton = null;

		}

	}

	disconnect(){

		this.#resizeObserver?.disconnect?.();

		this.#resizeObserver = null;

		this.#activeMenu?.menu?.container?.hidePopover?.();

		this.#activeMenu = null;

		if( this.nodes.toolbar ){

			bobber.abortController.abort( this.nodes.toolbar );

			bobber.untrackNodes( [ this.nodes.toolbar ] );

		}

		this.entries = [];

		this.groups.clear();

		this.nodes.toolbar = null;

		this.nodes.left = null;

		this.nodes.right = null;

		this.nodes.actionsBtn = null;

		this.nodes.skeleton = null;

	}

}

export { Toolbar };

/* Описание, Примеры, Examples

	=============================================================================
	АТОМ КОМАНДНОЙ ПАНЕЛИ ( Toolbar )
	=============================================================================
	Универсальная адаптивная командная панель [data-area="toolbar"] для таблиц,
	списков сущностей (EntityList) и шапок секций.

	РЕЖИМЫ РАЗМЕЩЕНИЯ КНОПОК ( placement ):
	- 'main' -> Всегда выводится в основной панели (не уходит в доп. меню)
	- 'auto' -> (По умолчанию для правой группы) Выводится в панели, пока хватает
	            места слева направо; при нехватке ширины переносится в меню (⋮)
	- 'menu' -> Всегда выводится только в выпадающем меню (⋮)

	ГРУППЫ ПЕРЕКЛЮЧАТЕЛЕЙ ( type: 'radio' | 'checkbox' ):
	- Синхронизируют состояние (.active на панели и отметку в ContextMenu)
	  независимо от того, какие пункты группы остались на панели, а какие ушли в (⋮).
	- При ресайзе контейнера (ResizeObserver) открытое меню (⋮) автоматически
	  закрывается, а раскладка кнопок пересчитывается заново.

	ОБРАБОТКА СОБЫТИЙ:
	- Кнопки на основной панели и пункты в ContextMenu несут одинаковые name / data-role.
	- Подписка выполняется штатно через EventHandlers:
	  handlers.button( 'toggle-move', 'click', btn => { ... }, this, scopeNameClass );

	ПРИМЕР КОНФИГУРАЦИИ ( смешанный тулбар: тайтлы + иконки + радиогруппа ):
	let toolbar = new Toolbar( this, {
		add: {
			title: 'Добавить запись',
			align: 'left',
			placement: 'main'
		},
		export: {
			role: 'export',
			icon: 'bi-download',
			title: 'Экспорт',
			align: 'right',
			placement: 'auto'
		},
		filtsort: {
			role: 'filtsort',
			icon: 'bi-filter',
			title: 'Фильтры',
			badge: 2,
			align: 'right',
			placement: 'auto'
		},
		actionMode: {
			type: 'radio',
			allowEmpty: true,
			groupTitle: 'Действия со строками',
			value: '',
			items: {
				move:   { role: 'toggle-move',   value: 'move',   icon: 'glyphicon-sort',  title: 'Переместить строки', layout: 'icon', placement: 'main' },
				delete: { role: 'toggle-delete', value: 'delete', icon: 'glyphicon-trash', title: 'Удалить строки',     layout: 'icon', placement: 'menu' }
			}
		}
	});

*/
