// import { Toolbar } from '/lib/bobber/control/atoms/toolbar/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { ContextMenu } from '/lib/bobber/control/contextMenu/index.js';

import { uiLocalStateManager } from '/lib/bobber/service/uiLocalStateManager.js';



import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


const BUTTON_PRESETS = Object.freeze( {

	divider: {

		type: 'divider'

	},

	add: {

		type: 'button',

		role: 'add',

		icon: 'glyphicon-plus',

		title: 'Добавить',

		layout: 'link',

		placement: 'main'

	},

	filtsort: {

		type: 'button',

		role: 'filtsort',

		icon: 'bi-filter',

		title: 'Фильтры',

		tooltip: 'Фильтры и сортировка',

		placement: 'auto'

	},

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

	setting: {

		type: 'button',

		role: 'setting',

		icon: 'bi-sliders',

		title: 'Настройки',

		tooltip: 'Настройки',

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

	#normalizeEntry( key, rawVal, itemsAttr = {}, group = null )
	{

		let preset = BUTTON_PRESETS[ key ] ?? {};

		let custom = core.isObject( rawVal ) ? rawVal : {};

		let entryType = custom.type ?? preset.type ?? ( group ? 'button' : null );

		if( !entryType ){

			console.warn( `[Toolbar] Не указан обязательный параметр type для элемента: "${key}"` );

			return null;

		}

		if( entryType === 'divider' ){

			return {

				key,

				type: 'divider',

				node: null

			};

		}

		if( entryType === 'label' ){

			let labelItem = { ...itemsAttr, ...custom };

			labelItem.key = key;

			labelItem.type = 'label';

			labelItem.name ??= key;

			labelItem.placement ??= 'main';

			labelItem.node = null;

			labelItem.overflowed = false;

			return labelItem;

		}

		if( entryType !== 'button' ){

			console.warn( `[Toolbar] Неподдерживаемый type "${entryType}" для элемента: "${key}"` );

			return null;

		}

		let item = { ...preset, ...itemsAttr, ...custom };

		item.key = key;

		item.type = 'button';

		item.role ??= key;

		item.value ??= item.mode ?? key;

		item.placement ??= 'auto';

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

					let entry = this.#normalizeEntry( itemKey, itemRaw, groupItemsAttr, group );

					if( !entry ) continue;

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

				let entry = this.#normalizeEntry( key, rawVal, rootItemsAttr, null );

				if( entry ){

					this.entries.push( entry );

				}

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

	#buildLabelNode( entry )
	{

		let labelNode = controlCore.buildControlArea( 'label', 'div', this.owner );

		let { name, icon, title, badge, tooltip, className, visible } = entry;

		if( name ) labelNode.setAttribute( 'name', name );

		if( className ){

			labelNode.classList.add( ...className.trim().split( /\s+/ ) );

		}

		if( tooltip ) labelNode.setAttribute( 'title', tooltip );

		if( visible === false ) labelNode.classList.add( 'hidden' );

		if( icon ){

			labelNode.append( controlCore.getIconNode( icon ) );

		}

		if( title !== undefined && title !== null && title !== '' ){

			let span = document.createElement( 'span' );

			span.textContent = title;

			labelNode.append( span );

		}

		if( badge !== undefined && badge !== null && badge !== '' ){

			let badgeNode = document.createElement( 'span' );

			badgeNode.className = 'badge';

			badgeNode.textContent = badge;

			labelNode.append( badgeNode );

		}

		entry.node = labelNode;

		return labelNode;

	}

	buildNode(){

		this.#resolveEntries();

		let contentEntries = this.entries.filter( e => e.type !== 'divider' );

		if( !contentEntries.length ) return null;

		let hasMoreButton = contentEntries.some( e => e.type === 'button' && ( e.placement === 'menu' || e.placement === 'auto' ) );

		let toolbar = this.nodes.toolbar = controlCore.buildControlArea( 'toolbar', 'div', this.owner );

		if( this.config.className ){

			toolbar.classList.add( ...this.config.className.trim().split( /\s+/ ) );

		}

		for( let entry of this.entries ){

			if( entry.type === 'divider' ){

				let hr = entry.node = document.createElement( 'hr' );

				toolbar.append( hr );

				continue;

			}

			if( entry.type === 'label' ){

				if( entry.placement === 'menu' ) continue;

				let labelNode = this.#buildLabelNode( entry );

				toolbar.append( labelNode );

				continue;

			}

			if( entry.placement === 'menu' ) continue;

			let btnNode = this.#buildButtonNode( entry );

			toolbar.append( btnNode );

		}

		if( hasMoreButton ){

			let moreButton = this.nodes.moreButton = controlCore.buildControlButton( {
				name: 'toolbar-more',
				icon: 'bi-three-dots-vertical',
				tooltip: 'Действия',
				layout: 'icon'
			}, this.owner );

			toolbar.append( moreButton );

		}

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

		let { toolbar, moreButton } = this.nodes;

		if( !toolbar || this.#isCalculating ) return;

		if( !toolbar.isConnected || toolbar.offsetWidth === 0 ) return;

		this.#isCalculating = true;

		try {

			let visibleEntries = this.entries.filter( e => e.type !== 'divider' && e.placement !== 'menu' && e.node );

			let hasFixedMenuButtons = this.entries.some( e => e.type === 'button' && e.placement === 'menu' );

			for( let entry of visibleEntries ){

				entry.overflowed = false;

				entry.node.classList.remove( 'is-overflowed' );

			}

			if( moreButton ){

				moreButton.classList.remove( 'hidden' );

			}

			let toolbarStyle = getComputedStyle( toolbar );

			let padX = ( parseFloat( toolbarStyle.paddingLeft ) || 0 ) + ( parseFloat( toolbarStyle.paddingRight ) || 0 );

			let gap = parseFloat( toolbarStyle.columnGap || toolbarStyle.gap ) || 0;

			let innerWidth = toolbar.clientWidth - padX;

			let fixedEntries = visibleEntries.filter( e => e.placement === 'main' && !e.node.classList.contains( 'hidden' ) );

			let autoEntries = visibleEntries.filter( e => e.placement === 'auto' && !e.node.classList.contains( 'hidden' ) );

			let calcUsedWidth = ( activeAuto, showMore ) => {

				let count = fixedEntries.length + activeAuto.length + ( showMore ? 1 : 0 );

				let itemsWidth = 0;

				for( let entry of fixedEntries ){

					itemsWidth += entry.node.offsetWidth;

				}

				for( let entry of activeAuto ){

					itemsWidth += entry.node.offsetWidth;

				}

				if( showMore && moreButton ){

					itemsWidth += moreButton.offsetWidth;

				}

				return itemsWidth + Math.max( 0, count - 1 ) * gap;

			};

			let activeAuto = [ ...autoEntries ];

			let overflowedButtonsCount = 0;

			while( activeAuto.length > 0 ){

				let needMore = hasFixedMenuButtons || overflowedButtonsCount > 0;

				if( calcUsedWidth( activeAuto, needMore ) <= innerWidth ) break;

				let hiddenEntry = activeAuto.pop();

				hiddenEntry.overflowed = true;

				hiddenEntry.node.classList.add( 'is-overflowed' );

				if( hiddenEntry.type === 'button' ){

					overflowedButtonsCount++;

				}

			}

			if( moreButton ){

				let needMenu = hasFixedMenuButtons || overflowedButtonsCount > 0;

				moreButton.classList.toggle( 'hidden', !needMenu );

			}

		} finally {

			this.#isCalculating = false;

		}

	}

	#buildMenuItems()
	{

		let menuEntries = this.entries.filter( e =>
			e.type === 'button' && ( e.placement === 'menu' || e.overflowed ) );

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

			if( entry.type === 'button' && entry.group ){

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

	setLabel( target, data = {} ){

		let entry = this.entries.find( item => item.type === 'label' && ( item.key === target || item.name === target ) );

		let labelNode = entry?.node ?? this.nodes.toolbar?.querySelector( `[data-area="label"][name="${target}"]` );

		if( !labelNode ) return;

		if( core.isString( data ) ){

			data = { title: data };

		}

		if( 'title' in data ){

			if( entry ) entry.title = data.title;

			let span = labelNode.querySelector( ':scope > span:not(.badge)' );

			if( data.title === undefined || data.title === null || data.title === '' ){

				span?.remove();

			} else {

				if( !span ){

					span = document.createElement( 'span' );

					let badgeNode = labelNode.querySelector( ':scope > .badge' );

					if( badgeNode ){

						labelNode.insertBefore( span, badgeNode );

					} else {

						labelNode.append( span );

					}

				}

				span.textContent = data.title;

			}

		}

		if( 'badge' in data ){

			if( entry ) entry.badge = data.badge;

			let badgeNode = labelNode.querySelector( ':scope > .badge' );

			if( data.badge === undefined || data.badge === null || data.badge === '' ){

				badgeNode?.remove();

			} else {

				if( !badgeNode ){

					badgeNode = document.createElement( 'span' );

					badgeNode.className = 'badge';

					labelNode.append( badgeNode );

				}

				badgeNode.textContent = data.badge;

			}

		}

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

		this.nodes.moreButton = null;

		this.nodes.skeleton = null;

	}

}


console.log( '[ Toolbar:: Инициализация модуля ]' );


export { Toolbar };

/* Описание, Примеры, Examples

	=============================================================================
	АТОМ КОМАНДНОЙ ПАНЕЛИ ( Toolbar )
	=============================================================================
	Универсальная адаптивная командная панель [data-area="toolbar"] для таблиц,
	списков сущностей (EntityList) и шапок секций.
	Рендерится в единый плоский flex-контейнер без разделения на левую/правую
	группы: прижатие кнопок к правому краю задаётся элементом разделителя
	(divider: true / divider: { type: 'divider' }), который рендерит <hr> с
	margin-inline-end: auto. При нехватке ширины кнопки с placement: 'auto'
	уходят в выпадающее меню (⋮) справа налево.

	Использует единый глобальный реестр слушателей ToolbarRegistry (один
	ResizeObserver и один делегированный click на документ с автоочисткой
	при удалении последнего тулбара со страницы; для ручного удаления доступен
	статический метод Toolbar.remove( toolbarNode )).

	АВТОНОМНОЕ ХРАНЕНИЕ СОСТОЯНИЙ ( UiLocalStateManager ):
	- Тулбар сам читает при инициализации и сохраняет при клике состояния
	  переключателей (toggleButtons / radio / checkbox) в localStorage по пути:
	  <путь_родителя>/<toolbar.name>/<ключ_кнопки>
	- Для вложенных списков внутри элементов EntityList передавайте в конфиг
	  уникальное имя с ID сущности: name: `toolbar[${project.id}]` — это
	  изолирует состояния каждого экземпляра тулбара в localStorage.
	- Отключить сохранение для конкретного тулбара можно через persist: false
	  (также отключается автоматически при owner.prop.readOnly === true).

	СВОЙСТВА КОНФИГУРАЦИИ TOOLBAR:
	- name: string					-> Имя тулбара в пути хранения (по умолчанию 'toolbar')
	- persist: boolean				-> Сохранять состояния переключателей в localStorage (по умолчанию true)
	- className: string				-> Дополнительные CSS-классы на [data-area="toolbar"]
	- itemsAttr: Object				-> Общие атрибуты для элементов в items
	- items: Object					-> Словарь элементов панели (type обязателен для всех не-пресетов):
	    - divider: true | { type: 'divider' } -> Разделитель (<hr>), прижимающий следующие элементы вправо
	    - <labelKey>: Object		-> Текстовая метка / заголовок ([data-area="label"]):
	        - type: 'label'			-> Обязательный тип для метки
	        - name: string			-> Имя метки (по умолчанию совпадает с ключом)
	        - title: string			-> Текст метки
	        - icon: string			-> Класс иконки слева
	        - badge: string|number	-> Бейдж/версия справа от текста
	        - tooltip: string		-> Всплывающая подсказка
	        - className: string		-> Доп. классы (например, 'is-muted' для подзаголовка)
	        - placement: 'main'|'auto' -> При 'auto' и нехватке ширины скрывается (в меню ⋮ не переносится)
	    - <btnKey>: true | Object	-> Одиночная кнопка (пресеты наследуют type: 'button'):
	        - type: 'button'		-> Обязателен для всех кнопок, не входящих в BUTTON_PRESETS
	        - name: string			-> Уникальное имя кнопки (для подписки handlers.button( name, ... ))
	        - role: string			-> Роль кнопки (data-role, по умолчанию совпадает с ключом)
	        - icon: string			-> Класс иконки ('glyphicon-plus', 'bi-filter' и др.)
	        - title: string			-> Текст кнопки (если layout: 'icon', переносится в tooltip)
	        - tooltip: string		-> Всплывающая подсказка и заголовок пункта при переносе в меню (⋮)
	        - badge: string|number	-> Счётчик/бейдж на кнопке
	        - placement: 'main'|'auto'|'menu' -> Режим размещения (по умолчанию 'auto')
	        - layout: 'link'|'icon'	-> Вид кнопки (если задан 'icon', title не выводится в панели)
	    - <groupKey>: Object		-> Группа переключателей (конфиг в стиле ToggleButtons):
	        - type: 'toggleButtons' | 'radio' | 'checkbox'
	        - allowEmpty: boolean	-> Разрешить повторным кликом снимать выбор в radio-режиме
	        - title: string			-> Заголовок группы в выпадающем меню (⋮)
	        - value: string|Array	-> Активное значение (или массив значений для checkbox)
	        - itemsAttr: Object		-> Общие атрибуты кнопок группы
	        - items: Object			-> Кнопки группы (поддерживают isDefault: true)


	======================================================================
	ПРИМЕР 1 ( смешанный тулбар таблицы с разделителем ):

	let toolbar = new Toolbar( this, {

		name: 'toolbar',

		itemsAttr: {
			layout: 'link'
		},

		items: {

			add: {
				title: 'Добавить запись',
				type: 'button',
				placement: 'main'
			},

			divider: true,

			export: {
				type: 'button',
				role: 'export',
				icon: 'bi-download',
				title: 'Экспорт',
				placement: 'auto'
			},

			filtsort: {
				type: 'button',
				role: 'filtsort',
				icon: 'bi-filter',
				title: 'Фильтры',
				badge: 3,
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
						type: 'button',
						role: 'toggle-move',
						value: 'move',
						icon: 'glyphicon-sort',
						tooltip: 'Переместить строки',
						placement: 'main'
					},

					delete: {
						type: 'button',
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

	======================================================================
	ПРИМЕР 2 ( тулбар вложенного списка внутри элемента EntityList с изоляцией по ID ):
	
	let taskToolbar = new Toolbar( entityList, {

		name: `toolbar[${project.id}]`,

		items:{

			add:{
				type: 'button', 
				name: 'tasks-add',
				title: 'Добавить задачу',
				placement: 'main'
			},

			divider: true,

			filtsort:{
				type: 'button', 
				name: 'tasks-filtsort',
				icon: 'bi-filter',
				title: 'Фильтры',
				placement: 'auto'
			},

			listMode:{

				type: 'toggleButtons',
				allowEmpty: true,
				title: 'Режим списка',
				itemsAttr: { layout: 'icon' },

				items:{

					edit:{
						type: 'button',
						role: 'task-mode-edit',
						value: 'edit',
						icon: 'bi-pencil',
						tooltip: 'Редактировать',
						placement: 'auto'
					},

					move:{
						type: 'button',
						role: 'task-mode-move',
						value: 'move',
						icon: 'bi-arrows-move',
						tooltip: 'Переместить',
						placement: 'auto'
					},

					delete:{
						type: 'button',
						role: 'task-mode-delete',
						value: 'delete',
						icon: 'bi-trash',
						tooltip: 'Удалить',
						placement: 'menu'
					}

				}

			}

		}

	});

*/