// import { Toolbar } from '/lib/bobber/control/atoms/toolbar/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { ContextMenu } from '/lib/bobber/control/contextMenu/index.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


const BUTTON_PRESETS = Object.freeze({

	add: {
		role: 'add',
		icon: 'glyphicon-plus',
		title: 'Добавить',
		layout: 'link',
		align: 'left'
	},

	filtsort: {
		role: 'filtsort',
		icon: 'bi-filter',
		tooltip: 'Фильтры и сортировка',
		layout: 'icon',
		align: 'right'
	},

	edit: {
		role: 'toggle-edit',
		mode: 'edit',
		icon: 'glyphicon-pencil',
		tooltip: 'Редактировать записи',
		layout: 'icon',
		align: 'right'
	},

	move: {
		role: 'toggle-move',
		mode: 'move',
		icon: 'glyphicon-sort',
		tooltip: 'Переместить строки',
		layout: 'icon',
		align: 'right'
	},

	delete: {
		role: 'toggle-delete',
		mode: 'delete',
		icon: 'glyphicon-trash',
		tooltip: 'Удалить строки',
		layout: 'icon',
		align: 'right'
	},

	setting: {
		role: 'setting',
		icon: 'bi-sliders',
		tooltip: 'Настройки',
		layout: 'icon',
		align: 'right'
	},

	actions: {
		role: 'actions',
		icon: 'bi-three-dots-vertical',
		tooltip: 'Действия',
		layout: 'icon',
		align: 'right'
	}

});


class Toolbar {

	owner = null;

	config = {};

	nodes = {
		toolbar: null,
		left: null,
		right: null
	};

	constructor( owner, config = {} ){

		this.owner = owner;
		this.config = core.isObject( config ) ? config : {};

	}

	#resolveButtons()
	{

		let left = [];
		let right = [];

		for( let [ key, rawVal ] of Object.entries( this.config ) ){

			if( !rawVal ) continue;

			let preset = BUTTON_PRESETS[ key ] ?? {};
			let item = core.isObject( rawVal ) ? { ...preset, ...rawVal } : { ...preset };

			item.key = key;
			item.role ??= key;
			item.layout ??= item.title ? 'link' : 'icon';
			item.align ??= 'right';

			if( item.align === 'left' ){

				left.push( item );

			} else {

				right.push( item );

			}

		}

		return { left, right };

	}


	#buildButtonNode( item )
	{

		let btn = controlCore.buildControlButton( item, this.owner );

		btn.dataset.key = item.key;

		return btn;

	}

	buildNode(){

		let { left, right } = this.#resolveButtons();

		if( !left.length && !right.length ) return null;

		let toolbar = this.nodes.toolbar = controlCore.buildControlArea( 'toolbar', 'div', this.owner );
		let leftGroup = this.nodes.left = controlCore.buildControlArea( 'button-group', 'div' );
		let rightGroup = this.nodes.right = controlCore.buildControlArea( 'button-group', 'div' );

		leftGroup.dataset.align = 'left';
		rightGroup.dataset.align = 'right';

		left.forEach( item => leftGroup.append( this.#buildButtonNode( item ) ) );
		right.forEach( item => rightGroup.append( this.#buildButtonNode( item ) ) );

		toolbar.append( leftGroup, rightGroup );

		return toolbar;

	}

	setActiveMode( mode = '' ){

		let { toolbar } = this.nodes;
		if( !toolbar ) return;

		toolbar.querySelectorAll( 'button.active' ).forEach( btn => btn.classList.remove( 'active' ) );

		if( mode ){

			toolbar.querySelector( `button[data-mode="${mode}"], button[data-role="toggle-${mode}"]` )?.classList.add( 'active' );

		}

	}

	setBadge( key, value ){

		let btn = this.nodes.toolbar?.querySelector( `button[data-key="${key}"]` );

		if( !btn ) return;

		let badgeNode = btn.querySelector( ':scope > .badge' );

		if( value === undefined || value === null || value === '' ){

			badgeNode?.remove();

			return;

		}

		if( !badgeNode ){

			badgeNode = document.createElement( 'span' );

			badgeNode.className = 'badge';

			btn.append( badgeNode );

		}

		badgeNode.textContent = value;

	}

	openActionsMenu( anchorBtn, items ){

		if( !anchorBtn || !Array.isArray( items ) || !items.length ) return null;

		return ContextMenu.show({
			items,
			className: 'right'
		}, anchorBtn );

	}

	disconnect(){

		bobber.untrackNodes( [ this.nodes.toolbar ] );
		this.nodes.toolbar = null;
		this.nodes.left = null;
		this.nodes.right = null;

	}

}

export { Toolbar };


/* Описание, Примеры, Examples

	=============================================================================
	АТОМ КОМАНДНОЙ ПАНЕЛИ ( Toolbar )
	=============================================================================
	Переиспользуемая командная панель [data-area="toolbar"] для таблиц и списков.
	По умолчанию все кнопки выключены — состав задаёт родительский контрол.

	ДОСТУПНЫЕ ПРЕСЕТЫ КНОПОК:
	- add       -> Кнопка добавления слева (+ Добавить, layout: 'link')
	- filtsort  -> Кнопка фильтров и сортировки справа (layout: 'icon')
	- edit      -> Кнопка переключения режима редактирования (mode: 'edit', layout: 'icon')
	- move      -> Кнопка переключения режима сортировки (mode: 'move', layout: 'icon')
	- delete    -> Кнопка переключения режима удаления (mode: 'delete', layout: 'icon')
	- setting   -> Кнопка настроек (layout: 'icon')
	- actions   -> Кнопка выпадающего меню действий (ContextMenu, layout: 'icon')

	ПАРАМЕТРЫ КНОПКИ В КОНФИГЕ:
	- title     -> Текст внутри кнопки
	- tooltip   -> Всплывающая подсказка (атрибут title)
	- badge     -> Счётчик / бейдж внутри кнопки (<span class="badge">)
	- layout    -> Вариант отображения (data-layout): 'icon' (по умолчанию без title), 'link' (по умолчанию с title), 'overlay' или не задан
	- icon      -> Имя иконки (glyphicon-* или bi-*)
	- role      -> Атрибут data-role
	- align     -> 'left' | 'right'

	ПРИМЕР ИСПОЛЬЗОВАНИЯ В КОНТРОЛЕ:
	let toolbar = new Toolbar( this, {
		add: true,
		inbox: {
			role: 'inbox',
			icon: 'bi-inbox',
			title: 'Входящие',
			badge: 12,
			align: 'left'
		},
		filtsort: { badge: 2 },
		actions: true
	});
	let node = toolbar.buildNode();
	if( node ) container.append( node );

	// Обновление бейджа на лету:
	toolbar.setBadge( 'inbox', 15 );

*/


/* TODO / ПЛАН ДОРАБОТОК ПО TOOLBAR И ИНТЕГРАЦИИ:

1. Что уже сделано:
   - Создан атом Toolbar (control/atoms/toolbar/index.js + index.css) с разметкой [data-area="toolbar"] и двумя группами кнопок [data-area="btn-group"][data-align="left" | "right"].
   - Toolbar подключён в Table (control/table/index.js), заголовок [data-area="legend"] вынесен отдельно наверх.
   - В UiLocalStateManager добавлены однострочные методы getIf() и setFilled(), к ним подключено сохранение/восстановление actionMode и columnLayout в Table.

2. Что осталось доделать в следующей сессии:
   - Расширить кнопку меню действий в Toolbar: поддержка произвольного набора пунктов (меню как в 1С, куда можно прятать кнопки правой группы при нехватке места или по конфигу) без привязки к подсветке .active на кнопке меню.
   - Перевести EntityList (control/entityList/index.js + index.css) на атом Toolbar (заменить HTML-шаблоны ToolbarButtons и класс .toolbar на [data-area="toolbar"]).
   - Перевести тудушник (TodoControl + его CSS) на [data-area="toolbar"] и удалить дублирующие стили тулбара из бизнес-CSS.

*/