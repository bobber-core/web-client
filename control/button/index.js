
// import { Button } from '/lib/bobber/control/button/index.js';


import bobber from '/lib/bobber/bobber.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { Page } from '/lib/bobber/control/page/index.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


let scopeNameClass = 'Button';

class Button extends BaseControl {

    getContainer(){

		let { prop } = this;

		let buttonNode = this.container = document.createElement( 'button' );


		if( 'name' in prop ) buttonNode.setAttribute( 'name', prop.name );

		if( 'className' in prop ) buttonNode.className = prop.className;

		if( 'tooltip' in prop ) buttonNode.setAttribute( 'title', prop.tooltip );

		if( 'check' in prop && prop.check ) buttonNode.classList.add( 'active' );

		if( 'visible' in prop && !prop.visible ) buttonNode.classList.add( 'hidden' );

		if( 'role' in prop ) buttonNode.dataset.role = prop.role;

		if( 'mode' in prop ) buttonNode.dataset.mode = prop.mode;

		if( 'icon' in prop ) buttonNode.insertAdjacentElement( 'afterbegin',

			controlCore.getIconNode( prop.icon )

		);

		if( 'title' in prop ){

			let { title} = prop;

			if( 'icon' in prop ) title = `<span>${title}</span>`;

			buttonNode.insertAdjacentHTML( "beforeend", title );

		};

		bobber.nodeContexter.set( buttonNode, this );

		return buttonNode;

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
			title: 'Добавить',				// -> Наименование, выводится внутри кнопки
			tooltip: 'Добавить',			// -> Наименование, выводится в аттрибут title
			className:'btn btn-actions',	// -> Классы, будут добавлены в аттрибут class
			visible: false,					// -> Признак отображения. Если ложь, то кнопке будет добавлен класс 'hidden'
			check: false,					// -> Признак выбора. Если истина, то кнопке будет добавлен класс 'active'
			icon: 'glyphicon-plus'			// -> Имя иконки, glyphicon или bi
		},

	}

*/