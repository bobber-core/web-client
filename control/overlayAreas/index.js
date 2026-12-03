
// import { OverlayAreas } from '/lib/bobber/control/overlayAreas/index.js';


import bobber from '/lib/bobber/bobber.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import cryptoHelper from '/lib/bobber/utils/cryptoHelper.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


class OverlayAreas extends BaseControl {

	static areasClassName(){

		return {

			topLeft:      'p-t-l',
			topCenter:    'p-t-c',
			topRight:     'p-t-r',

			centerLeft:   'p-c-l',
			centerCenter: 'p-c-c',
			centerRight:  'p-c-r',

			bottomLeft:   'p-b-l',
			bottomCenter: 'p-b-c',
			bottomRight:  'p-b-r'

		};

	};

	nodes = {

		topLeft: null, 
		topCenter: null,
		topRight: null,
		centerLeft: null,
		centerCenter: null,
		centerRight: null,
		bottomLeft: null,
		bottomCenter: null,
		bottomRight: null

	};

    constructor( prop, opts, parent ){

		super( prop, opts, parent );

		this.prop.items ??= {};

		this.prop.areas ??= [];

		this.prop.containerTeg ??= 'div';

    }

    getContainer(){

		if( this.container ) return this.container;

		let { ctr, prop, nodes, opts } = this;

		let { areas, items } = prop;

		let panelNode = this.container = document.createElement( prop.containerTeg );

        panelNode.classList.add( 'overlay-areas' );

		let areasClassName = OverlayAreas.areasClassName();

		for( let [ key, imap ] of Object.entries( prop.areas ) ){

			let areaNode = nodes[ key ] = document.createElement( 'div' );

			let areaClass = areasClassName[ key ];

			if( areaClass ) areaNode.className = areaClass;

			this.displayItems( items, opts, imap, areaNode );

            panelNode.insertAdjacentElement( 'beforeend', areaNode );

		};

		{ // Подписка подождёт пока контейнер добавят в дом и установить имя анкор

			let observer = new MutationObserver( ( mutations, obs ) => {

				if ( panelNode.parentNode && document.contains( panelNode ) ) {

					this.bindAnchor();

					obs.disconnect();

				}

			});

			observer.observe( document.body, { childList: true, subtree: true } );

		}

		bobber.nodeContexter.set( panelNode, this );

		return this.container;

	}

	bindAnchor(){

		let { container } = this; if( !container ) return;

		let parent = container.parentNode;

		if (!parent) return;

		let parentAnchor = parent.style.anchorName || parent.computedStyleMap().get( 'anchor-name' )?.toString();

		if( !parentAnchor || parentAnchor === 'none' ){

			parentAnchor = `--overlay-auto-anchor-${cryptoHelper.randomUUID()}`;

			parent.style.anchorName = parentAnchor;

		}

		container.style.setProperty( '--local-anchor', parentAnchor );

	}

	moveToParent( newParent ){

		let { container } = this; if( !container || !newParent ) return;

		newParent.insertAdjacentElement( 'beforeend',  container );

		this.bindAnchor();

	}

}



bobber.controls.register( 'overlayAreas', OverlayAreas );

export { OverlayAreas };


/* Описание, Примеры, Examples

	let items = {

		panel: {

			name: 'historyOverlayAreas',
			type: 'overlayAreas',
			containerTeg: 'li',
			areas: {
				bottomRight: [ 'view' ]
			},
			items: {
				view: {
					name: `${prop.name}-view-toggle`,
					type: 'toggleButtons',
					mode: 'single',
					itemsAttr: {
						type: 'button',
						isDefault: false,
						className: "btn btn-overlay"
					},
					items: {
						list: {
							tooltip: "Отображать списком",
							isDefault: true,
							icon: 'bi-list-ul',
							value: "list",
						},
						graph: {
							tooltip: "Отображать графом",
							icon: 'bi-diagram-3',
							value: "graph"
						}
					}
				}
			}
		}

	};

*/