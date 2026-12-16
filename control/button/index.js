
// import { Button } from '/lib/bobber/control/button/index.js';


import bobber from '/lib/bobber/bobber.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


let scopeNameClass = 'Button';

class Button extends BaseControl {

	getContainer(){

		let buttonNode = this.container = controlCore.buildControlButton( this.prop, this );

		bobber.nodeContexter.set( buttonNode, this );

		this.wait.controlReady.doneOne();

		return buttonNode;

	}

	setBadge( value ){

		let { container, prop } = this;

		if( !container ) return;

		prop.badge = value;

		let badgeNode = container.querySelector( ':scope > .badge' );

		if( value === undefined || value === null || value === '' ){

			badgeNode?.remove();

			return;

		}

		if( !badgeNode ){

			badgeNode = document.createElement( 'span' );

			badgeNode.className = 'badge';

			container.append( badgeNode );

		}

		badgeNode.textContent = value;

	}

}


bobber.controls.register( 'button', Button );

export { Button };


/* Описание, Примеры, Examples

	// Все свойства кроме type необязательные

	items: {

		addBtn: {
			type: 'button',
			name: 'addBtn',					// -> Наименование, выводится в аттрибут name
			role: 'add',					// -> Роль кнопки, выводится в аттрибут data-role
			mode: 'add',					// -> Режим кнопки, выводится в аттрибут data-mode
			layout: 'link',					// -> Вариант отображения (data-layout): не задан (обычная кнопка), 'icon' ( отображается только иконка без рамки ), 'link' ( отображается как ссылка, меняется цвет текста ), 'overlay' ( иконка в круглом контейнере )
			title: 'Добавить',				// -> Текст внутри кнопки
			tooltip: 'Добавить',			// -> Всплывающая подсказка, выводится в аттрибут title
			badge: 0,						// -> Счётчик / бейдж внутри кнопки (<span class="badge">)
			visible: false,					// -> Признак отображения. Если ложь, то кнопке будет добавлен класс 'hidden'
			check: false,					// -> Признак выбора. Если истина, то кнопке будет добавлен класс 'active'
			icon: 'glyphicon-plus'			// -> Имя иконки, glyphicon или bi
		},

	}

	// Динамическое обновление бейджа у инстанса Button:
	buttonControl.setBadge( 5 );	// Установить значение (включая 0)
	buttonControl.setBadge( '' );	// Удалить бейдж

*/
