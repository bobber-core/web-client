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
		text: 'Добавить',
		className: 'btn btn-link',
		align: 'left'
	},

	filtsort: {
		role: 'filtsort',
		icon: 'bi-filter',
		title: 'Фильтры и сортировка',
		className: 'btn btn-icon',
		align: 'right'
	},

	edit: {
		role: 'toggle-edit',
		mode: 'edit',
		icon: 'glyphicon-pencil',
		title: 'Редактировать записи',
		className: 'btn btn-icon',
		align: 'right'
	},

	move: {
		role: 'toggle-move',
		mode: 'move',
		icon: 'glyphicon-sort',
		title: 'Переместить строки',
		className: 'btn btn-icon',
		align: 'right'
	},

	delete: {
		role: 'toggle-delete',
		mode: 'delete',
		icon: 'glyphicon-trash',
		title: 'Удалить строки',
		className: 'btn btn-icon',
		align: 'right'
	},

	setting: {
		role: 'setting',
		icon: 'bi-sliders',
		title: 'Настройки',
		className: 'btn btn-icon',
		align: 'right'
	},

	actions: {
		role: 'actions',
		icon: 'bi-three-dots-vertical',
		title: 'Действия',
		className: 'btn btn-icon',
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
			item.className ??= item.text ? 'btn btn-link' : 'btn btn-icon';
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

		let btn = controlCore.buildControlButton({
			role: item.role,
			icon: item.icon,
			text: item.text
		}, this.owner );

		if( item.name ) btn.setAttribute( 'name', item.name );
		if( item.mode ) btn.dataset.mode = item.mode;
		if( item.className ) btn.className = item.className;
		if( item.title ) btn.title = item.title;

		return btn;

	}

	buildNode(){

		let { left, right } = this.#resolveButtons();

		if( !left.length && !right.length ) return null;

		let toolbar = this.nodes.toolbar = controlCore.buildControlArea( 'toolbar', 'div', this.owner );
		let leftGroup = this.nodes.left = controlCore.buildControlArea( 'btn-group', 'div' );
		let rightGroup = this.nodes.right = controlCore.buildControlArea( 'btn-group', 'div' );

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
	- add       -> Кнопка добавления слева (+ Добавить)
	- filtsort  -> Кнопка фильтров и сортировки справа
	- edit      -> Кнопка переключения режима редактирования (mode: 'edit')
	- move      -> Кнопка переключения режима сортировки (mode: 'move')
	- delete    -> Кнопка переключения режима удаления (mode: 'delete')
	- setting   -> Кнопка настроек
	- actions   -> Кнопка выпадающего меню действий (ContextMenu)

	ПРИМЕР ИСПОЛЬЗОВАНИЯ В КОНТРОЛЕ:
	let toolbar = new Toolbar( this, {
		add: true,
		actions: true
	});
	let node = toolbar.buildNode();
	if( node ) container.append( node );

*/



/* TODO / ПЛАН ДОРАБОТОК ПО TOOLBAR И ИНТЕГРАЦИИ:

1. Что уже сделано:
   - Создан атом Toolbar (control/atoms/toolbar/index.js + index.css) с разметкой [data-area="toolbar"] и двумя группами кнопок [data-area="btn-group"][data-align="left" | "right"].
   - Toolbar подключён в Table (control/table/index.js), заголовок [data-area="legend"] вынесен отдельно наверх.
   - В UiLocalStateManager добавлены однострочные методы getIf() и setFilled(), к ним подключено сохранение/восстановление actionMode и columnLayout в Table.

2. Что осталось доделать в следующей сессии:
   - Перевести EntityList (control/entityList/index.js + index.css) на атом Toolbar (заменить HTML-шаблоны ToolbarButtons и класс .toolbar на [data-area="toolbar"]).
   - Перевести тудушник (TodoControl + его CSS) на [data-area="toolbar"] и удалить дублирующие стили тулбара из бизнес-CSS.
   - Расширить кнопку меню действий в Toolbar: поддержка произвольного набора пунктов (меню как в 1С, куда можно прятать кнопки правой группы при нехватке места или по конфигу) без привязки к подсветке .active на кнопке меню.
   - Оставшиеся задачи по Table (если актуально):
     * Корректное отображение рамки ячейки при входе в редактирование (с учётом overflow).
     * Очистка устаревших *_ref полей в строке при смене ведомого контрола в DependentControl (например, при переключении с «День недели» на «Точная дата»).

*/