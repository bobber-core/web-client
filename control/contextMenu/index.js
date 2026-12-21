
// import { ContextMenu } from '/lib/bobber/control/contextMenu/index.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import cryptoHelper from '/lib/bobber/utils/cryptoHelper.js';

import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];


class ContextMenu{

	ctr = this;

	prop = null;

	root = null;

    container = null;

	items = null;

	anchorName = `--context-menu-anchor-${cryptoHelper.randomUUID()}`;

	static itemNodes = new WeakMap();

	isSubmenu = null;

	eventControl = new AbortController();

	submenuObserver = null;

    static show( prop, root ) {

		let menu = new ContextMenu( prop, root );

		let { signal } = menu.eventControl;

		return { menu, signal };

    }

    constructor( prop, root ) {

		root.style.anchorName = this.anchorName;

		this.root = root;

		this.prop = prop;

		this.isSubmenu = root.classList.contains('submenu');

        this.items = prop.items ??= [];

        this.#create();

    }

    #create()
	{

        let { ctr, prop, root, items, isSubmenu } = this;

		let menu = this.container = document.createElement('div');

        menu.className = 'context-menu';

		if( prop.className ) menu.classList.add( prop.className );

        menu.setAttribute( 'popover', 'auto' );

		let renderer = {
			button: ctr.buildItemButton,
			header: ctr.buildItemHeader,
			divider: ctr.buildItemDivider
		};

        items.forEach( item => {

            let type = item.type ?? 'button';

			renderer[ type ]?.call?.( ctr, item );

        });

		root.append( menu );

		menu.showPopover();

        if( isSubmenu ){

			this.#positionSubmenu();

		} else {

			this.#positionMainMenu();

		}

		this.#subscribeEvents();

    }

	buildItemButton( item ){

		let { container, eventControl }  = this;

		let itemNode = document.createElement( 'button' );

		let { name, role, className, handler, type = 'button', icon, useCheck, radioGroup, check, value } = item;

		if( name ) itemNode.setAttribute( 'name', name );

		if( role ) itemNode.dataset.role = role;


		if( className ) itemNode.classList.add( className );

		if( icon ){

			let iconNode = controlCore.getIconNode( icon );

			itemNode.insertAdjacentElement( 'beforeend', iconNode );

		}

		if( handler ){

			itemNode.addEventListener( 'click', e => {

				handler(e);

			}, { signal: eventControl.signal });

		}

		let itemTitle = item.title || item.tooltip || '';

		itemNode.insertAdjacentHTML( 'beforeend', `<span>${itemTitle}</span>` );

		if( useCheck || radioGroup ){

			let input = document.createElement( 'input' );

			if( radioGroup ){

				input.setAttribute( 'name', radioGroup );

			}

			input.setAttribute( 'type', useCheck ? 'checkbox' : 'radio' );

			input.setAttribute( 'value', value );

			if( check ){

				input.setAttribute( 'checked', "" );

			}

			itemNode.insertAdjacentElement( 'beforeend', input );

		}


		item.isSubmenu = item.items && item.items.length > 0;

		if( item.isSubmenu ){

			itemNode.classList.add( 'submenu' );

		}

		ContextMenu.itemNodes.set( itemNode, item );

		container.append( itemNode );

	}

	buildItemHeader( item ){

		let { container }  = this;

		let itemNode = document.createElement( 'header' );

		itemNode.insertAdjacentHTML( 'beforeend', `${item.title}` );

		ContextMenu.itemNodes.set( itemNode, item );

		container.append( itemNode );

	}

	buildItemDivider( item ){

		let { container }  = this;

		let itemNode = document.createElement( 'hr' );

		ContextMenu.itemNodes.set( itemNode, item );

		container.append( itemNode );

	}


	destroy(){

		let { container, eventControl, submenuObserver } = this;

		eventControl.abort();

		submenuObserver?.disconnect?.();

		container.remove();

	}

	#subscribeEvents()
	{

		let { root, prop, container, isSubmenu } = this;

		container.addEventListener( 'toggle', e => {

			if( e.newState == 'closed' ){

				this.destroy();

			}

		});

		container.addEventListener( 'click', e => {

			let btn = e.target.closest( 'button' );

			let itemMenu = ContextMenu.itemNodes.get( btn );

			if( itemMenu ){

				let { isSubmenu, useCheck, radioGroup } = itemMenu;

				if( isSubmenu ){

					e.stopPropagation();

					let inline = prop.inline;

					ContextMenu.show( { ...itemMenu, inline }, btn );

				} else

				if( useCheck ){

					let curInput = toggleCheckButton( btn, itemMenu );

				} else

				if( radioGroup ){

					let nextVal = itemMenu.allowEmpty ? !itemMenu.check : true;

					let curInput = setCheckButton( btn, itemMenu, nextVal );

					btn.parentElement.querySelectorAll( `input[name="${radioGroup}"]` ).forEach( input => {

						if( input === curInput ) return;

						let button = input.closest( 'button' );

						let otherItem = ContextMenu.itemNodes.get( button );

						if( otherItem ){

							otherItem.check = false;

							input.checked = false;

						}

					});

					container.hidePopover();

				}

				else { // Обычная кнопка закрывает меню при нажатии

					container.hidePopover();

				}

			} else {

				container.hidePopover();

			}


			function setCheckButton( btn, itemMenu, value ){

				let input = btn.querySelector( 'input' );

				if( input.checked !== value ){

					input.checked = value

				};

				itemMenu.check = value;

				return input;

			}

			function toggleCheckButton( btn, itemMenu ){

				let input = btn.querySelector( 'input' );

				input.checked = !input.checked;

				itemMenu.check = input.checked;

				return input;

			}

		});

	}

    #positionMainMenu()
    {

		let { root, container: menu, anchorName } = this;

		let minWidth = menu.computedStyleMap().get( 'min-width' ).value || 160;

		menu.style.positionAnchor = anchorName;

		let rootRect = root.getBoundingClientRect();
		let spaceRight = window.innerWidth - rootRect.right;
		let spaceLeft = rootRect.left;

		if( spaceLeft > spaceRight ){

			menu.classList.add('right');

			menu.dataset.submenuDirection = 'left';

		} else {

			menu.dataset.submenuDirection = 'right';

		}

    }

	#positionSubmenu()
	{

		let { container: menu, root, eventControl } = this;


		let menuStyleMap = menu.computedStyleMap();

		let offsetX = parseFloat( menuStyleMap.get( '--menu-offset-x' ) ) || 0;

		let offsetY = parseFloat( menuStyleMap.get( '--menu-offset-y' ) ) || 0;


		let updatePosition = () => {

			// Получаем точные координаты родительской кнопки на экране
			let rootRect = root.getBoundingClientRect();

			let parentMenu = root.closest( '.context-menu' );

			let direction = parentMenu?.dataset?.submenuDirection ?? 'right';

			menu.dataset.submenuDirection = direction;

			let left = rootRect.left;

			{ // Х-КООРДИНАТА ВЫХОД ЗА ПРЕДЕЛЫ ДОКУМЕНТА

				let menuWidth = menu.offsetWidth;

				if( direction === 'right' ){

					if( left + menuWidth + offsetX > window.innerWidth ){

						menu.dataset.submenuDirection = 'left';

					}

				} else {

					if( left - offsetX < 0 ){

						menu.dataset.submenuDirection = 'right';

					}

				}

			}

			let top = rootRect.top + rootRect.height;

			{ // Y-КООРДИНАТА ВЫХОД ЗА ПРЕДЕЛЫ ДОКУМЕНТА

				let menuHeight = menu.offsetHeight;

				if( top + menuHeight > window.innerHeight ){

					top = rootRect.top + offsetY + offsetY - menuHeight;

				}

			}

			menu.style.setProperty('--menu-left', `${left}px`);
			menu.style.setProperty('--menu-top', `${top}px`);

		};

		let submenuObserver = this.submenuObserver = new ResizeObserver( () => {

			updatePosition();

		});

		submenuObserver.observe( root );
		submenuObserver.observe( menu );

		window.addEventListener('resize', updatePosition, { signal: eventControl.signal });
		window.addEventListener('scroll', updatePosition, { capture: true, passive: true, signal: eventControl.signal });

		updatePosition();

	}

}

/*
	
	ContextMenu.show({
		items: [
			{
				title: "Проект",
				type: 'header'
			},
			{ 
				name: "project-edit",
				title: "Изменить",
				icon: "glyphicon-pencil"
			},
			{ 
				name: "project-delete",
				title: "Удалить",
				icon: "glyphicon-trash"
			},
			{
				name: "project-history",
				title: "История изменений",
				icon: "bi-clock"
			},
			{
				type: 'divider'
			},
			{
				title: "Задания",
				type: 'header'
			},
			{ 
				name: "add-task",
				title: "Добавить чек",
				icon: "glyphicon-plus"
			},
			{
				type: 'divider'
			},

			{ // Так можно задать вложенное меню
				title: "Дополнительно",
				icon: "glyphicon-menu-right",
				items: [
					{ // Обработка события в хендлере подписки
						name: "archive-project",
						title: "Архивировать проект"
					},
					{ // Прямое указание хендлера в конфиге
						title: "Экспорт",
						items: [
							{
								title: "Экспорт в Excel",
								handler: () => { console.log('Экспортируем в Excel...'); }
							},
							{
								title: "Экспорт в Word",
								handler: () => { console.log('Экспортируем в Word...'); }
							},
							{
								title: "Экспорт в PDF",
								handler: () => { console.log('Экспортируем в PDF...'); }
							}
						]
					}
				]
			},
			
		]
	}, btn );


	// Пример использования пунктов с чеком и с радио отметкой
	// В радиоотметках возможно устанавливать значение по умолчанию
	ContextMenu.show({
		items: [
			{ // Задания:
				title: "Задания",
				type: 'header'
			},
			{ // Показывать не выполненные
				name: "set-setting-project-check",
				title: "Показывать не выполненные",
				useCheck: true,
				value: 'showNotCompleted'
			},
			{ // Показывать выполненные
				name: "set-setting-project-check",
				title: "Показывать выполненные",
				useCheck: true,
				value: 'showCompleted'
			},
			{ type: 'divider' },
			{ // Показывать все задания
				name: "set-setting-project-radio",
				title: "Показывать все задания",
				radioGroup: 'showAssign',
				value: ''
				default: true // Если будут выключены все, то это значение отметится автоматически
			},
			{ // Показывать не выполненные
				name: "set-setting-project-radio",
				title: "Показывать не выполненные",
				radioGroup: 'showAssign',
				value: 'NotCompleted'
			},
			{ // Показывать выполненные
				name: "set-setting-project-radio",
				title: "Показывать выполненные",
				radioGroup: 'showAssign',
				value: 'Completed'
			}
		]
	}, btn );


*/



export { ContextMenu };