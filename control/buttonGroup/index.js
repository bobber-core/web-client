
// import { ButtonGroup } from '/lib/bobber/control/buttonGroup/index.js';


import bobber from '/lib/bobber/bobber.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];




let scopeNameClass = 'ButtonGroup';

class ButtonGroup extends BaseControl {

	constructor( prop, opts, parent ){

		super( prop, opts, parent );

		this.prop.items ??= {};

		this.prop.itemsAttr ??= {};

		this.prop.layout ??= 'inline';

		for( let item of Object.values( this.prop.items ) ){

			for( let [ key, value ] of Object.entries( this.prop.itemsAttr ) ){

				item[ key ] ??= value;

			}

		}

	}

	getContainer(){

		if( this.container ) return this.container;

		let { prop, opts } = this;

		let { items, layout } = prop;

		let groupNode = this.container = document.createElement( 'div' );

		groupNode.classList.add( 'btn-group' );

		if( layout ) groupNode.dataset.layout = layout;

		if( prop.className ) groupNode.classList.add( ...prop.className.trim().split( /\s+/ ) );

		if( prop.name ) groupNode.dataset.name = prop.name;

		let imap = Object.keys( items );

		if( imap.length > 0 ){

			this.displayItems( items, opts, imap, groupNode );

		}

		bobber.nodeContexter.set( groupNode, this );

		this.wait.runTrack( [ 'controlReady' ], async () => {

			await Promise.all(

				( this.controlsList ?? [] ).map( c => c.wait?.controlReady?.getWhenReady?.() )

			);

		});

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
			layout: "inline",						// -> Вариант отображения (data-layout): 'inline' (по умолчанию, в ряд с gap), 'stacked' (вертикально), 'compact' (без зазора)
			itemsAttr: {							// -> Общие для всех кнопок свойства
				type: 'button',
				isDefault: false,
				layout: 'link'
			},
			items: {								// -> В items перечисляются кнопки и индивидуальные свойства
				add: {
					role: 'add',
					title: "Добавить",
					tooltip: "Добавить элемент",
					icon: 'glyphicon-plus'
				},
				filter: {
					role: 'filter',
					title: "Фильтры",
					icon: 'bi-filter',
					badge: 2
				},
				delete: {
					role: 'delete',
					title: "Удалить",
					icon: 'bi-x'
				}
			}
		}

	}

*/
