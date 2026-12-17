// import { ButtonGroup } from '/lib/bobber/control/buttonGroup/index.js';


import bobber from '/lib/bobber/bobber.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


let scopeNameClass = 'ButtonGroup';

class ButtonGroup extends BaseControl {

	nodes = {
		legend: null,
		body: null,
		buttonGroup: null
	};

	constructor( prop, opts, parent ){

		super( prop, opts, parent );

		let buttonLayouts = [ 'segmented', 'single', 'compact', 'wrap' ];

		if( buttonLayouts.includes( prop.layout ) && !prop.buttonsLayout ){

			prop.buttonsLayout = prop.layout;
			prop.layout = 'stacked';

		}

		prop.layout ??= 'stacked';
		prop.buttonsLayout ??= 'inline';
		prop.showLegend ??= Boolean( prop?.title );
		prop.items ??= {};
		prop.itemsAttr ??= {};

		for( let item of Object.values( prop.items ) ){

			for( let [ key, value ] of Object.entries( prop.itemsAttr ) ){

				item[ key ] ??= value;

			}

		}

	}

	getContainer(){

		if( this.container ) return this.container;

		let { prop, opts, nodes } = this;

		let { items, layout, buttonsLayout, title, showLegend, className } = prop;

		let container = this.container = controlCore.buildControlContainer( prop, 'div', this );

		if( className ) container.classList.add( ...className.trim().split( /\s+/ ) );

		let groupNode = null;

		if( showLegend ){

			if( layout ) container.dataset.layout = layout;

			let legendNode = nodes.legend = controlCore.buildControlArea( 'legend', 'div' );

			legendNode.innerHTML = `<label>${title}:</label>`;

			let bodyNode = nodes.body = controlCore.buildControlArea( 'body', 'div' );

			groupNode = nodes.buttonGroup = controlCore.buildControlArea( 'button-group', 'div', this );

			bodyNode.append( groupNode );

			container.append( legendNode, bodyNode );

		} else {

			groupNode = nodes.buttonGroup = container;

			groupNode.dataset.area = 'button-group';

		}

		if( buttonsLayout ) groupNode.dataset.buttonsLayout = buttonsLayout;

		let imap = Object.keys( items );

		if( imap.length > 0 ){

			this.displayItems( items, opts, imap, groupNode );

		}

		this.wait.runTrack( [ 'controlReady' ], async () => {

			await Promise.all(

				( this.controlsList ?? [] ).map( c => c.wait?.controlReady?.getWhenReady?.() )

			);

		});

		return container;

	}

}

bobber.controls.register( 'buttonGroup', ButtonGroup );

export { ButtonGroup };

/* Описание, Примеры, Examples

	items: {

		// 1. Плоская группа кнопок без заголовка (корневой div сам является [data-area="button-group"])
		actionsButtons: {
			name: "actionsButtons",
			type: "buttonGroup",
			buttonsLayout: "inline",				// -> Раскладка кнопок (data-buttons-layout): 'inline' (строго в линию, nowrap), 'wrap' (в ряд с переносом), 'stacked' (стопкой 100%), 'segmented' (капсула), 'compact', 'single'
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
		},

		// 2. Группа кнопок с заголовком (разворачивает полный каркас legend + body)
		modeButtons: {
			name: "modeButtons",
			type: "buttonGroup",
			title: "Режим",							// -> Наличие title включает showLegend и полный каркас контрола
			layout: "adaptive",						// -> Раскладка legend + body: 'stacked' (по умолчанию), 'inline', 'adaptive'
			buttonsLayout: "inline",				// -> Раскладка кнопок (data-buttons-layout): 'inline' (строго в линию, nowrap), 'wrap' (в ряд с переносом), 'stacked' (стопкой 100%), 'segmented' (капсула), 'compact', 'single'
			items: { ... }
		}

	}

*/
