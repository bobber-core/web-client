
// import { ButtonGroup } from '/lib/bobber/control/buttonGroup/index.js';


import bobber from '/lib/bobber/bobber.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';


let scopeNameClass = 'ButtonGroup';

class ButtonGroup extends BaseControl {

	constructor( prop, opts, parent ) {

		super( prop, opts, parent );

		this.prop.items ??= {};

	}

	getContainer(){

		if( this.container ) return this.container;

		let { prop, opts } = this;

		let { items } = prop;

		let groupNode = this.container = document.createElement( 'div' );

		groupNode.classList.add( 'btn-group' );

		if( 'className' in prop ) groupNode.className = prop.className;

		if ( prop.name ) groupNode.dataset.name = prop.name;

		let imap = Object.entries( items ).map( ( [ s ] ) => s );


		if( imap.length > 0 ){

			this.displayItems( items, opts, imap, groupNode );

		}

		bobber.nodeContexter.set( groupNode, this );

		return groupNode;

	}

}


bobber.controls.register( 'buttonGroup', ButtonGroup );

export { ButtonGroup };


/* Описание, Примеры, Examples


	items: {

		actionsButtons: {
			name: "actionsButtons",
			type: "buttonGroup",
			itemsAttr: {								// -> Тут задаются общие для всех кнопок свойства
				type: 'button',
				isDefault: false,
				className: "btn btn-actions"
			},
			items: {									// -> В items, перечисляются кнопки и индивидуальные свойства
				add: {
					role: 'add',
					title: "Добавить",
					icon: 'glyphicon-plus'
				},
				delete: {
					role: 'delete',
					title: "Удалить",
					icon: 'bi-x'
				},
				move: {
					role: 'move',
					title: "Переместить",
					icon: 'bi-grip-vertical'
				},

			}

		}

	}

*/