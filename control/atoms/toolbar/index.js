// import { Toolbar } from '/lib/bobber/control/atoms/toolbar/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { ContextMenu } from '/lib/bobber/control/contextMenu/index.js';

import { Input } from '/lib/bobber/control/input/index.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { uiLocalStateManager } from '/lib/bobber/service/uiLocalStateManager.js';



import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'Toolbar';


let BASE_PRESETS = Object.freeze( {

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

	setting: {

		type: 'button',

		role: 'setting',

		icon: 'bi-sliders',

		title: 'Настройки',

		tooltip: 'Настройки',

		placement: 'auto'

	},

	search: {

		type: 'search',

		role: 'search',

		icon: 'bi-search',

		title: 'Поиск',

		tooltip: 'Поиск',

		placeholder: 'Поиск...',

		mode: 'expand',

		placement: 'main'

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

class ToolbarSearch {

	constructor( hub ){

		this.hub = hub;

	}

	#getOpts( entry )
	{

		if( entry.pathData ){

			return this.hub.opts;

		}

		entry.localOpts ??= {
			[ entry.name ]: entry.value ?? ''
		};

		return entry.localOpts;

	}

	getValue( entry ){

		let opts = this.#getOpts( entry );

		let path = entry.pathData || entry.name;

		return String( valueByPath.get( opts, path, '' ) ?? '' );

	}

	#syncValue( entry, value )
	{

		let val = String( value ?? '' ).trim();

		entry.value = val;

		if( entry.rawConfig ){

			entry.rawConfig.value = val;

		}

		return val;

	}

	buildNode( entry ){

		let { owner } = this.hub;

		let wrap = controlCore.buildControlArea( 'search', 'div', owner );

		entry.node = wrap;

		if( entry.mode === 'button' ){

			let btn = this.hub.buildButtonNode( entry );

			entry.buttonNode = btn;

			entry.node = btn;

			return btn;

		}

		let initialVal = this.getValue( entry );

		if( entry.mode === 'input' ){

			wrap.classList.add( 'is-expanded' );

			this.mountInput( entry, false );

			return wrap;

		}

		let btnConfig = {
			...entry,
			type: 'button',
			layout: entry.layout ?? 'icon',
			title: entry.layout === 'link' ? entry.title : ''
		};

		let btn = entry.buttonNode = controlCore.buildControlButton( btnConfig, owner );

		wrap.append( btn );

		if( initialVal !== '' ){

			btn.classList.add( 'hidden' );

			wrap.classList.add( 'is-expanded' );

			this.mountInput( entry, false );

		}

		return wrap;

	}

	mountInput( entry, autoFocus = false ){

		if( entry.inputControl ) return entry.inputControl;

		let { owner, nodes } = this.hub;

		let searchOpts = this.#getOpts( entry );

		let pathData = entry.pathData || entry.name;

		let inputProp = {
			name: entry.name,
			type: 'bobber.input',
			placeholder: entry.placeholder,
			icon: entry.icon,
			buttons: { clear: true },
			layout: 'stacked',
			showLegend: false,
			readOnly: Boolean( owner?.prop?.readOnly ),
			pathData
		};

		let inputControl = new Input( inputProp, searchOpts, owner );

		let inputNode = inputControl.getContainer();

		entry.inputControl = inputControl;

		entry.inputContainer = inputNode;

		entry.node.append( inputNode );

		let handlers = owner?.getParentEventHandlers?.( nodes.toolbar );

		if( handlers ){

			handlers.control( entry.name, 'data-changed', ( el, ctx ) => {

				let detail = ctx.originalEvent?.detail;

				if( detail?.control !== entry.inputControl ) return;

				let val = this.#syncValue( entry, detail.finalValue );

				if( entry.mode === 'expand' && val === '' && !entry.inputControl.isEditing() ){

					core.queueMacrotask( () => {

						if( !entry.inputControl || entry.inputControl.isEditing() ) return;

						if( this.getValue( entry ) === '' ){

							this.collapse( entry );

						}

					});

				}

			}, inputControl, scopeNameClass );

			handlers.control( entry.name, 'focusout', ( el, ctx ) => {

				if( el !== inputNode || entry.mode !== 'expand' ) return;

				let { relatedTarget } = ctx.originalEvent;

				if( relatedTarget && inputNode.contains( relatedTarget ) ) return;

				core.queueMacrotask( () => {

					if( !entry.inputControl || entry.inputControl.isEditing() ) return;

					if( this.getValue( entry ) === '' ){

						this.collapse( entry );

					}

				}, 30 );

			}, inputControl, scopeNameClass );

		}

		if( autoFocus ){

			core.queueMacrotask( () => inputControl.focus() );

		}

		return inputControl;

	}

	expand( entry ){

		if( entry?.type !== 'search' || entry.mode !== 'expand' || entry.inputControl ) return false;

		entry.buttonNode?.classList.add( 'hidden' );

		entry.node.classList.add( 'is-expanded' );

		this.mountInput( entry, true );

		this.hub.recalculateLayout();

		return true;

	}

	collapse( entry ){

		if( entry.mode !== 'expand' || !entry.inputControl ) return;

		entry.inputControl.disconnect();

		entry.inputControl = null;

		entry.inputContainer?.remove();

		entry.inputContainer = null;

		entry.node.classList.remove( 'is-expanded' );

		entry.buttonNode?.classList.remove( 'hidden' );

		this.hub.recalculateLayout();

	}

	switchOpts( newOpts ){

		for( let entry of this.hub.entries ){

			if( entry.type !== 'search' ) continue;

			if( entry.pathData && entry.inputControl ){

				entry.inputControl.switchOpts?.( newOpts, false );

			}

		}

	}

	onSearch( handlers, callback, owner = this.hub.owner, scope = scopeNameClass ){

		if( !handlers || typeof callback !== 'function' ) return false;

		let searchEntries = this.hub.entries.filter( e => e.type === 'search' && e.mode !== 'button' );

		if( !searchEntries.length ) return false;

		for( let entry of searchEntries ){

			handlers.control( entry.name, 'data-changed', ( el, ctx ) => {

				if( !this.hub.nodes.toolbar?.contains( el ) ) return;

				let detail = ctx.originalEvent?.detail;
				if( !detail ) return;

				ctx.stop();
				callback( detail.finalValue ?? '', detail, ctx );

			}, owner, scope );

		}

		return true;

	}

	disconnect(){

		for( let entry of this.hub.entries ){

			if( entry.type !== 'search' ) continue;

			entry.inputControl?.disconnect?.();

			entry.inputControl = null;

			entry.inputContainer = null;

		}

	}

}


class Toolbar {

	owner = null;

	config = {};

	opts = {};

	presets = {};

	search = null;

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

	constructor( owner, config = {}, opts = null ){

		this.owner = owner;

		this.config = core.isObject( config ) ? config : {};

		this.opts = opts ?? owner?.opts ?? {};

	}

	registerPresets( presets = {} ){

		if( core.isObject( presets ) ){

			Object.assign( this.presets, presets );

		}

		return this;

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

		let preset = this.presets[ key ] ?? BASE_PRESETS[ key ] ?? {};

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

		}  else

		if( entryType === 'label' ){

			let labelItem = { ...itemsAttr, ...custom };

			labelItem.key = key;

			labelItem.type = 'label';

			labelItem.name ??= key;

			labelItem.placement ??= 'main';

			labelItem.node = null;

			labelItem.overflowed = false;

			return labelItem;

		} else

		if( entryType === 'search' ){

			let item = { ...preset, ...itemsAttr, ...custom };

			item.key = key;

			item.type = 'search';

			item.name ??= key;

			item.role ??= key;

			item.mode ??= 'expand';

			item.placement ??= 'main';

			item.placeholder ??= 'Поиск...';

			item.value ??= '';

			item.rawConfig = core.isObject( rawVal ) ? rawVal : null;

			item.inputControl = null;

			item.node = null;

			item.buttonNode = null;

			item.inputContainer = null;

			item.overflowed = false;

			return item;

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

			let groupTypes = [ 'buttonGroup', 'toggleButtons', 'radio', 'checkbox' ];

			let isGroup = core.isObject( rawVal )
				&& groupTypes.includes( rawVal.type )
				&& core.isObject( rawVal.items );

			if( isGroup ){

				let isToggleGroup = rawVal.type !== 'buttonGroup';

				let groupMode = rawVal.type === 'checkbox' ? 'checkbox' : ( isToggleGroup ? 'radio' : 'buttonGroup' );

				let groupItemsAttr = {
					...rootItemsAttr,
					...( core.isObject( rawVal.itemsAttr ) ? rawVal.itemsAttr : {} )
				};

				let group = {

					key,

					type: groupMode,

					buttonsLayout: rawVal.buttonsLayout ?? 'inline',

					allowEmpty: isToggleGroup ? ( rawVal.allowEmpty ?? ( groupMode === 'radio' ) ) : false,

					title: rawVal.title ?? rawVal.groupTitle ?? '',

					value: groupMode === 'checkbox'
						? new Set( Array.isArray( rawVal.value ) ? rawVal.value : [] )
						: ( isToggleGroup ? ( rawVal.value ?? '' ) : null ),

					items: []

				};

				for( let [ itemKey, itemRaw ] of Object.entries( rawVal.items ) ){

					if( !itemRaw ) continue;

					let entry = this.#normalizeEntry( itemKey, itemRaw, groupItemsAttr, group );

					if( !entry ) continue;

					if( isToggleGroup && entry.isDefault && groupMode === 'radio' && group.value === '' ){

						group.value = entry.value;

					}

					if( isToggleGroup && entry.isDefault && groupMode === 'checkbox' ){

						group.value.add( entry.value );

					}

					group.items.push( entry );

					this.entries.push( entry );

				}

				if( isToggleGroup && group.items.length ){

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

		if( !group || group.type === 'buttonGroup' ) return Boolean( entry.check );

		if( group.type === 'checkbox' ){

			return group.value.has( entry.value );

		}

		return group.value === entry.value;

	}

	buildButtonNode( entry )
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

			if( entry.type === 'search' ){

				if( entry.placement === 'menu' ) continue;

				this.search ??= new ToolbarSearch( this );

				let searchNode = this.search.buildNode( entry );

				toolbar.append( searchNode );

				continue;

			}

			if( entry.placement === 'menu' ) continue;


			let btnNode = this.buildButtonNode( entry );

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

		let entry = this.entries.find( item => item.node === btn || item.buttonNode === btn );

		if( this.search?.expand( entry ) ) return;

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

			if( entry.group && entry.group.type !== 'buttonGroup' ){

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

	onSearch( handlers, callback, owner = this.owner, scope = scopeNameClass ){

		return this.search?.onSearch( handlers, callback, owner, scope ) ?? false;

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

		this.search?.disconnect();

		this.search = null;


		if( this.nodes.toolbar ){

			ToolbarRegistry.unregister( this.nodes.toolbar );

		}


		this.entries = [];

		this.presets = {};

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

	СИГНАТУРА КОНСТРУКТОРА:
	new Toolbar( owner, config, opts )
	- owner: BaseControl | Object	-> Контрол-владелец панели (для иерархии событий и путей localStorage)
	- config: Object				-> Декларативная конфигурация тулбара (name, persist, className, itemsAttr, items)
	- opts: Object					-> Контекст данных контрола (если не передан, берётся из owner.opts)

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

	ПУБЛИЧНЫЕ МЕТОДЫ TOOLBAR:
	- toolbar.registerPresets( presets ) -> Регистрирует или переопределяет локальные пресеты элементов владельца (возвращает this для цепочного вызова):
	    - presets: Object			-> Словарь пресетов { [ presetName ]: { type, role, icon, title, ... } }; перекрывает BASE_PRESETS при совпадении имён
	- toolbar.onSearch( handlers, callback, owner, scope ) -> Подписывает владельца на изменение строки поиска (если элемент search отсутствует в конфиге тулбара — безопасно игнорируется и возвращает false):
	    - handlers: EventHandlers	-> Экземпляр шины событий владельца (this.eventHandlers)
	    - callback: Function		-> Обработчик ( value, detail, ctx ) => { ... }
	    - owner: Object				-> Контрол-владелец подписки (для автоочистки при disconnect)
	    - scope: string				-> Имя скоупа обработчика (например, 'Table')

	СВОЙСТВА КОНФИГУРАЦИИ TOOLBAR:
	- name: string					-> Имя тулбара в пути хранения (по умолчанию 'toolbar')
	- persist: boolean				-> Сохранять состояния переключателей в localStorage (по умолчанию true)
	- className: string				-> Дополнительные CSS-классы на [data-area="toolbar"]
	- itemsAttr: Object				-> Общие атрибуты для элементов в items
	- items: Object					-> Словарь элементов панели (type обязателен для всех не-пресетов):
	    - divider: true | { type: 'divider' } -> Разделитель (<hr>), прижимающий следующие элементы вправо
	    - search: true | Object		-> Поле поиска (ToolbarSearch на базе bobber.input, эмитит стандартный control:data-changed[name]):
	        - type: 'search'		-> Наследуется из пресета search
	        - name: string			-> Имя инпута для подписки handlers.control( name, 'data-changed', ... ) (по умолчанию 'search')
	        - mode: 'expand'|'input'|'button' -> 'expand' (кнопка лупы, раскрывающая инпут при клике; по умолчанию), 'input' (сразу смонтированный инпут), 'button' (только кнопка для кастомного диалога)
	        - placeholder: string	-> Подсказка в поле ввода (по умолчанию 'Поиск...')
	        - pathData: string		-> Путь в opts для сохранения строки поиска (если не указан, хранится в prop/конфиге элемента)
	        - placement: 'main'|'auto'|'menu' -> Режим размещения (по умолчанию 'main')
	    - <labelKey>: Object		-> Текстовая метка / заголовок ([data-area="label"]):
	        - type: 'label'			-> Обязательный тип для метки
	        - name: string			-> Имя метки (по умолчанию совпадает с ключом)
	        - title: string			-> Текст метки
	        - icon: string			-> Класс иконки слева
	        - badge: string|number	-> Бейдж/версия справа от текста
	        - tooltip: string		-> Всплывающая подсказка
	        - className: string		-> Доп. классы (например, 'is-muted' для подзаголовка)
	        - placement: 'main'|'auto' -> При 'auto' и нехватке ширины скрывается (в меню ⋮ не переносится)
	    - <btnKey>: true | Object	-> Одиночная кнопка (базовые пресеты BASE_PRESETS: add, filtsort, setting; локальные пресеты подключаются через toolbar.registerPresets()):
	        - type: 'button'		-> Обязателен для всех кнопок, не входящих в BASE_PRESETS или локальные presets
	        - name: string			-> Уникальное имя кнопки (для подписки handlers.button( name, ... ))
	        - role: string			-> Роль кнопки (data-role, по умолчанию совпадает с ключом)
	        - icon: string			-> Класс иконки ('glyphicon-plus', 'bi-filter' и др.)
	        - title: string			-> Текст кнопки (если layout: 'icon', переносится в tooltip)
	        - tooltip: string		-> Всплывающая подсказка и заголовок пункта при переносе в меню (⋮)
	        - badge: string|number	-> Счётчик/бейдж на кнопке
	        - placement: 'main'|'auto'|'menu' -> Режим размещения (по умолчанию 'auto')
	        - layout: 'link'|'icon'	-> Вид кнопки (если задан 'icon', title не выводится в панели)
	    - <groupKey>: Object		-> Группа кнопок или переключателей (поддерживает пресеты внутри items: { add: true, delete: { layout: 'icon' } }):
	        - type: 'buttonGroup' | 'toggleButtons' | 'radio' | 'checkbox' -> 'buttonGroup' — обычная группа кнопок без состояния; остальные — переключатели
	        - allowEmpty: boolean	-> Разрешить повторным кликом снимать выбор в radio-режиме
	        - title: string			-> Заголовок группы в выпадающем меню (⋮)
	        - value: string|Array	-> Активное значение (или массив значений для checkbox)
	        - itemsAttr: Object		-> Общие атрибуты кнопок группы
	        - items: Object			-> Кнопки группы (поддерживают пресеты и isDefault: true)



	======================================================================
	ПРИМЕР 1 ( смешанный тулбар таблицы с поиском и разделителем ):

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

			search: true,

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

	}, this.opts );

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

			search: {
				mode: 'input',
				placeholder: 'Найти задачу...',
				pathData: `data.search[${project.id}]`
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

	}, this.opts );

*/