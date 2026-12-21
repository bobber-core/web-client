// import { Toolbar } from '/lib/bobber/control/atoms/toolbar/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { ContextMenu } from '/lib/bobber/control/contextMenu/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';

import { uiLocalStateManager } from '/lib/bobber/service/uiLocalStateManager.js';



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

	}

} );


class ToolbarRegistry {

	static activeToolbars = new Set();

	static resizeObserver = null;

	static abortController = null;

	static register( toolbarNode, instance ){

		if( !toolbarNode || !instance ) return;

		bobber.nodeContexter.set( toolbarNode, instance );

		this.activeToolbars.add( toolbarNode );

		this.#ensureListeners();

		this.resizeObserver?.observe( toolbarNode );

	}

	static unregister( toolbarNode ){

		if( !toolbarNode ) return;

		this.resizeObserver?.unobserve( toolbarNode );

		this.activeToolbars.delete( toolbarNode );

		bobber.untrackNodes( [ toolbarNode ] );

		if( this.activeToolbars.size === 0 ){

			this.#destroyListeners();

		}

	}

	static #ensureListeners()
	{

		if( !this.resizeObserver ){

			this.resizeObserver = new ResizeObserver( entries => {

				for( let entry of entries ){

					let toolbar = bobber.nodeContexter.get( entry.target );

					if( !toolbar ) continue;

					toolbar.closeMoreMenu();

					toolbar.recalculateLayout();

				}

			});

		}

		if( !this.abortController ){

			this.abortController = new AbortController();

			let { signal } = this.abortController;

			document.addEventListener( 'click', e => {

				if( e.target.closest( '.context-menu' ) ) return;

				let toolbarNode = e.target.closest( '[data-area="toolbar"]' );

				if( !toolbarNode ) return;

				let toolbar = bobber.nodeContexter.get( toolbarNode );

				if( !toolbar ) return;

				let btn = e.target.closest( 'button' );

				if( !btn || !toolbarNode.contains( btn ) ) return;

				if( btn.name === 'toolbar-more' ){

					e.stopPropagation();

					toolbar.openMoreMenu( btn );

					return;

				}

				toolbar.handleButtonClick( btn, e );

			}, { signal } );

		}

	}

	static #destroyListeners()
	{

		this.resizeObserver?.disconnect();

		this.resizeObserver = null;

		this.abortController?.abort();

		this.abortController = null;

	}

}


class Toolbar {

	owner = null;

	config = {};

	entries = [];

	groups = new Map();

	nodes = {

		toolbar: null,

		left: null,

		right: null,

		moreButton: null,

		skeleton: null

	};

	#moreContextMenu = null;

	#isCalculating = false;

	static remove( toolbarNode ){

		let instance = bobber.nodeContexter.get( toolbarNode );

		if( instance ){

			instance.disconnect();

		} else {

			ToolbarRegistry.unregister( toolbarNode );

		}

	}

	constructor( owner, config = {} ){

		this.owner = owner;

		this.config = core.isObject( config ) ? config : {};

	}

	#getStorageTarget()
	{

		let ownerPath = uiLocalStateManager.resolveControlPath( this.owner );

		let toolbarName = this.config.name ?? 'toolbar';

		return `${ownerPath}/${toolbarName}`;

	}

	#canPersist()
	{

		if( this.config.persist === false ) return false;

		if( this.owner?.prop?.readOnly ) return false;

		return true;

	}

	#loadGroupState( group )
	{

		if( !this.#canPersist() ) return;

		let target = this.#getStorageTarget();

		for( let item of group.items ){

			let saved = uiLocalStateManager.get( target, item.key, undefined );

			if( saved === true ){

				if( group.type === 'checkbox' ){

					group.value.add( item.value );

				} else {

					group.value = item.value;

				}

			}

		}

	}

	#saveGroupState( group )
	{

		if( !this.#canPersist() ) return;

		let target = this.#getStorageTarget();

		for( let item of group.items ){

			let checked = this.#isEntryChecked( item );

			uiLocalStateManager.setFilled( target, item.key, checked ? true : null );

		}

	}

	#normalizeButton( key, rawVal, itemsAttr = {}, group = null )
	{

		let preset = BUTTON_PRESETS[ key ] ?? {};

		let custom = core.isObject( rawVal ) ? rawVal : {};

		let item = { ...preset, ...itemsAttr, ...custom };

		item.key = key;

		item.role ??= key;

		item.value ??= item.mode ?? key;

		item.align = group ? 'right' : ( item.align ?? 'right' );

		item.placement ??= item.align === 'left' ? 'main' : 'auto';

		item.layout ??= item.title ? 'link' : 'icon';

		if( item.layout === 'icon' ){

			if( item.title && !item.tooltip ){

				item.tooltip = item.title;

			}

			item.title = '';

		}

		item.group = group;

		item.node = null;

		item.overflowed = false;

		return item;

	}

	#resolveEntries()
	{

		this.entries = [];

		this.groups.clear();

		let rawItems = core.isObject( this.config.items ) ? this.config.items : {};

		let rootItemsAttr = core.isObject( this.config.itemsAttr ) ? this.config.itemsAttr : {};

		for( let [ key, rawVal ] of Object.entries( rawItems ) ){

			if( !rawVal || key === 'toolbar-more' ) continue;

			let isGroup = core.isObject( rawVal )
				&& ( rawVal.type === 'toggleButtons' || rawVal.type === 'radio' || rawVal.type === 'checkbox' )
				&& core.isObject( rawVal.items );

			if( isGroup ){

				let groupMode = rawVal.type === 'checkbox' ? 'checkbox' : 'radio';

				let groupItemsAttr = {
					...rootItemsAttr,
					...( core.isObject( rawVal.itemsAttr ) ? rawVal.itemsAttr : {} )
				};

				let group = {

					key,

					type: groupMode,

					buttonsLayout: rawVal.buttonsLayout ?? 'inline',

					allowEmpty: rawVal.allowEmpty ?? ( groupMode === 'radio' ),

					title: rawVal.title ?? rawVal.groupTitle ?? '',

					value: groupMode === 'checkbox'
						? new Set( Array.isArray( rawVal.value ) ? rawVal.value : [] )
						: ( rawVal.value ?? '' ),

					items: []

				};

				for( let [ itemKey, itemRaw ] of Object.entries( rawVal.items ) ){

					if( !itemRaw ) continue;

					let entry = this.#normalizeButton( itemKey, itemRaw, groupItemsAttr, group );

					if( entry.isDefault && groupMode === 'radio' && group.value === '' ){

						group.value = entry.value;

					}

					if( entry.isDefault && groupMode === 'checkbox' ){

						group.value.add( entry.value );

					}

					group.items.push( entry );

					this.entries.push( entry );

				}

				if( group.items.length ){

					this.#loadGroupState( group );

					this.groups.set( key, group );

				}

			} else {

				let entry = this.#normalizeButton( key, rawVal, rootItemsAttr, null );

				this.entries.push( entry );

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

		entry.node = btn;

		return btn;

	}

	buildNode(){

		this.#resolveEntries();

		if( !this.entries.length ) return null;

		let hasMoreButton = this.entries.some( e => e.placement === 'menu' || e.placement === 'auto' );

		let toolbar = this.nodes.toolbar = controlCore.buildControlArea( 'toolbar', 'div', this.owner );

		if( this.config.className ){

			toolbar.classList.add( ...this.config.className.trim().split( /\s+/ ) );

		}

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

		if( hasMoreButton ){

			let moreButton = this.nodes.moreButton = controlCore.buildControlButton( {
				name: 'toolbar-more',
				icon: 'bi-three-dots-vertical',
				tooltip: 'Действия',
				layout: 'icon'
			}, this.owner );

			rightGroup.append( moreButton );

		}

		toolbar.append( leftGroup, rightGroup );

		this.#syncAllGroupStates();

		this.toggleSkeletonState( true );

		ToolbarRegistry.register( toolbar, this );

		this.#scheduleInitialLayout();

		return toolbar;

	}

	handleButtonClick( btn, originalEvent = null ){

		let entry = this.entries.find( item => item.node === btn );

		if( entry?.group ){

			this.#handleEntryActivate( entry, originalEvent );

		}

	}

	#handleEntryActivate( entry, originalEvent = null )
	{

		let { group } = entry;

		if( !group ) return;

		let prevStates = new Map( group.items.map( item => [ item.key, this.#isEntryChecked( item ) ] ) );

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

		this.#saveGroupState( group );

		let changes = {};

		for( let item of group.items ){

			let nextChecked = this.#isEntryChecked( item );

			if( prevStates.get( item.key ) !== nextChecked ){

				changes[ item.key ] = nextChecked;

			}

		}

		if( Object.keys( changes ).length > 0 ){

			EventHandlers.emit( this.nodes.toolbar, 'toolbar-button-state-changed', {

				toolbar: this,

				owner: this.owner,

				group: group.key,

				changes,

				values: this.getValues(),

				states: this.getStates()

			} );

		}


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

	#scheduleInitialLayout()
	{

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

		let { toolbar, left, right, moreButton } = this.nodes;

		if( !toolbar || !right || this.#isCalculating ) return;

		if( !toolbar.isConnected || toolbar.offsetWidth === 0 ) return;

		this.#isCalculating = true;

		try {

			let rightEntries = this.entries.filter( e => e.align !== 'left' && e.placement !== 'menu' && e.node );

			let hasFixedMenuItems = this.entries.some( e => e.placement === 'menu' );

			for( let entry of rightEntries ){

				entry.overflowed = false;

				entry.node.classList.remove( 'is-overflowed' );

			}

			if( moreButton ){

				moreButton.classList.remove( 'hidden' );

			}

			let toolbarStyle = getComputedStyle( toolbar );

			let rightStyle = getComputedStyle( right );

			let padX = ( parseFloat( toolbarStyle.paddingLeft ) || 0 ) + ( parseFloat( toolbarStyle.paddingRight ) || 0 );

			let mainGap = parseFloat( toolbarStyle.columnGap || toolbarStyle.gap ) || 0;

			let rightGap = parseFloat( rightStyle.columnGap || rightStyle.gap ) || 0;

			let innerWidth = toolbar.clientWidth - padX;

			let leftWidth = left?.offsetWidth ?? 0;

			let moreButtonWidth = moreButton ? ( moreButton.offsetWidth + rightGap ) : 0;

			let availableForRight = innerWidth - leftWidth - ( leftWidth > 0 ? mainGap : 0 );

			let fixedEntries = rightEntries.filter( e => e.placement === 'main' );

			let autoEntries = rightEntries.filter( e => e.placement === 'auto' );

			let usedWidth = 0;

			fixedEntries.forEach( ( entry, idx ) => {

				usedWidth += entry.node.offsetWidth + ( idx > 0 ? rightGap : 0 );

			});

			let overflowCount = 0;

			for( let i = 0; i < autoEntries.length; i++ ){

				let entry = autoEntries[ i ];

				let btnWidth = entry.node.offsetWidth + ( usedWidth > 0 ? rightGap : 0 );

				let hasRemainingAuto = i < autoEntries.length - 1;

				let reserveMenu = ( hasFixedMenuItems || overflowCount > 0 || hasRemainingAuto ) ? moreButtonWidth : 0;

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

			if( moreButton ){

				let needMenu = hasFixedMenuItems || overflowCount > 0;

				moreButton.classList.toggle( 'hidden', !needMenu );

			}

			// Контрольный проход по зазору между left и right (с запасом при появлении moreButton)
			let visibleAuto = autoEntries.filter( e => !e.overflowed );

			while( visibleAuto.length > 0 ){

				let leftRect = left ? left.getBoundingClientRect() : null;

				let rightRect = right.getBoundingClientRect();

				let extraReserve = ( moreButton && moreButton.classList.contains( 'hidden' ) ) ? moreButton.offsetWidth : 4;

				let minGap = ( leftRect && leftRect.width > 0 ? mainGap : 0 ) + extraReserve;

				let actualGap = leftRect && leftRect.width > 0
					? ( rightRect.left - leftRect.right )
					: ( rightRect.left - toolbar.getBoundingClientRect().left );

				let isOverflowing = actualGap < minGap || toolbar.scrollWidth > toolbar.clientWidth;

				if( !isOverflowing ) break;

				let lastVisible = visibleAuto.pop();

				lastVisible.overflowed = true;

				lastVisible.node.classList.add( 'is-overflowed' );

				overflowCount++;

				if( moreButton ){

					moreButton.classList.remove( 'hidden' );

				}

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

				if( entry.group?.title ){

					items.push( {
						type: 'header',
						title: entry.group.title
					} );

				}

				lastGroupKey = currentGroupKey;

			}

			let menuItem = {
				name: entry.name,
				role: entry.role,
				mode: entry.mode,
				title: entry.title || entry.tooltip || entry.role || '',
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

	closeMoreMenu(){

		if( this.#moreContextMenu?.menu?.container?.isConnected ){

			this.#moreContextMenu.menu.container.hidePopover?.();

		}

		this.#moreContextMenu = null;

	}

	openMoreMenu( anchorBtn = this.nodes.moreButton, customItems = null ){

		let items = Array.isArray( customItems ) ? customItems : this.#buildMenuItems();

		if( !anchorBtn || !items.length ) return null;

		this.closeMoreMenu();

		this.#moreContextMenu = ContextMenu.show({
			items
		}, anchorBtn );

		return this.#moreContextMenu;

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

		this.#saveGroupState( group );

	}

	getValues(){

		let result = {};

		for( let [ key ] of this.groups ){

			result[ key ] = this.getValue( key );

		}

		return result;

	}

	getState( itemKey ){

		let entry = this.entries.find( item => item.key === itemKey || item.name === itemKey || item.role === itemKey );

		return entry ? this.#isEntryChecked( entry ) : false;

	}

	getStates(){

		let result = {};

		for( let entry of this.entries ){

			if( entry.group ){

				result[ entry.key ] = this.#isEntryChecked( entry );

			}

		}

		return result;

	}

	setBadge( target, value ){

		let entry = this.entries.find( item => item.name === target || item.role === target );

		if( entry ) entry.badge = value;

		let btn = entry?.node ?? this.nodes.toolbar?.querySelector( `button[ name="${target}" ], button[ data-role="${target}" ]` );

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

		this.closeMoreMenu();

		if( this.nodes.toolbar ){

			ToolbarRegistry.unregister( this.nodes.toolbar );

		}

		this.entries = [];

		this.groups.clear();

		this.nodes.toolbar = null;

		this.nodes.left = null;

		this.nodes.right = null;

		this.nodes.moreButton = null;

		this.nodes.skeleton = null;

	}

}


bobber.eventHandlerTypes.register( 'toolbar-button-state-changed', e => {

	let { currentTarget, target } = e;

	let element = target.closest( '[data-area="toolbar"]' );

	if( !element || !currentTarget.contains( element ) ) return;

	let command = `area:toolbar-button-state-changed[${element.dataset.area}]`;

	return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

});



console.log( '[ Toolbar:: Инициализация модуля ]' );

export { Toolbar };

/* Описание, Примеры, Examples

	=============================================================================
	АТОМ КОМАНДНОЙ ПАНЕЛИ ( Toolbar )
	=============================================================================
	Универсальная адаптивная командная панель [data-area="toolbar"] для таблиц,
	списков сущностей (EntityList) и шапок секций.
	Использует единый глобальный реестр слушателей ToolbarRegistry (один
	ResizeObserver и один делегированный click на документ с автоочисткой
	при удалении последнего тулбара со страницы; для ручного удаления доступен
	статический метод Toolbar.remove( toolbarNode )).

	АВТОНОМНОЕ ХРАНЕНИЕ СОСТОЯНИЙ ( UiLocalStateManager ):
	- Тулбар сам читает при инициализации и сохраняет при клике состояния
	  переключателей (toggleButtons / radio / checkbox) в localStorage по пути:
	  <путь_родителя>/<toolbar.name>/<ключ_кнопки>
	- Для вложенных списков внутри элементов EntityList (например, тулбары
	  списков задач у каждого проекта) передавайте в конфиг уникальное имя с ID
	  сущности: name: `toolbar[${project.id}]` — это изолирует состояния каждого
	  экземпляра тулбара в localStorage без привязки к индексам.
	- Отключить сохранение для конкретного тулбара можно через persist: false
	  (также отключается автоматически при owner.prop.readOnly === true).

	СВОЙСТВА КОНФИГУРАЦИИ TOOLBAR:
	- name: string					-> Имя тулбара в пути хранения (по умолчанию 'toolbar')
	- persist: boolean				-> Сохранять состояния переключателей в localStorage (по умолчанию true)
	- className: string				-> Дополнительные CSS-классы на [data-area="toolbar"]
	- itemsAttr: Object				-> Общие атрибуты для кнопок в items
	- items: Object					-> Словарь кнопок и групп переключателей:
	    - <btnKey>: true | Object	-> Одиночная кнопка (наследует пресет из BUTTON_PRESETS по ключу):
	        - name: string			-> Уникальное имя кнопки (для подписки handlers.button( name, ... ))
	        - role: string			-> Роль кнопки (data-role, по умолчанию совпадает с ключом)
	        - icon: string			-> Класс иконки ('glyphicon-plus', 'bi-filter' и др.)
	        - title: string			-> Текст кнопки (если layout: 'icon', переносится в tooltip)
	        - tooltip: string		-> Всплывающая подсказка и заголовок пункта при переносе в меню (⋮)
	        - badge: string|number	-> Счётчик/бейдж на кнопке
	        - align: 'left'|'right'	-> Выравнивание в группе (по умолчанию 'right')
	        - placement: 'main'|'auto'|'menu' -> Режим размещения
	        - layout: 'link'|'icon'	-> Вид кнопки (если задан 'icon', title не выводится в панели)
	    - <groupKey>: Object		-> Группа переключателей (конфиг в стиле ToggleButtons):
	        - type: 'toggleButtons' | 'radio' | 'checkbox'
	        - allowEmpty: boolean	-> Разрешить повторным кликом снимать выбор в radio-режиме
	        - title: string			-> Заголовок группы в выпадающем меню (⋮)
	        - value: string|Array	-> Активное значение (или массив значений для checkbox)
	        - itemsAttr: Object		-> Общие атрибуты кнопок группы
	        - items: Object			-> Кнопки группы (поддерживают isDefault: true)

	ПРИМЕР 1 ( смешанный тулбар таблицы в стиле bobber ):
	let toolbar = new Toolbar( this, {
		name: 'toolbar',
		itemsAttr: {
			layout: 'link'
		},
		items: {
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
				badge: 3,
				align: 'right',
				placement: 'auto'
			},
			actionMode: {
				type: 'toggleButtons',
				allowEmpty: true,
				title: 'Действия со строками',
				itemsAttr: {
					layout: 'icon'
				},
				items: {
					move: {
						role: 'toggle-move',
						value: 'move',
						icon: 'glyphicon-sort',
						tooltip: 'Переместить строки',
						placement: 'main'
					},
					delete: {
						role: 'toggle-delete',
						value: 'delete',
						icon: 'glyphicon-trash',
						tooltip: 'Удалить строки',
						placement: 'menu'
					}
				}
			}
		}
	});

	ПРИМЕР 2 ( тулбар вложенного списка внутри элемента EntityList с изоляцией по ID ):
	let taskToolbar = new Toolbar( entityList, {
		name: `toolbar[${project.id}]`,
		items: {
			add: { name: 'tasks-add', title: 'Добавить задачу', align: 'left', placement: 'main' },
			filtsort: { name: 'tasks-filtsort', icon: 'bi-filter', title: 'Фильтры', placement: 'auto' },
			listMode: {
				type: 'toggleButtons',
				allowEmpty: true,
				title: 'Режим списка',
				itemsAttr: { layout: 'icon' },
				items: {
					edit:   { role: 'task-mode-edit',   value: 'edit',   icon: 'bi-pencil', tooltip: 'Редактировать', placement: 'auto' },
					move:   { role: 'task-mode-move',   value: 'move',   icon: 'bi-arrows-move', tooltip: 'Переместить', placement: 'auto' },
					delete: { role: 'task-mode-delete', value: 'delete', icon: 'bi-trash', tooltip: 'Удалить', placement: 'menu' }
				}
			}
		}
	});

*/