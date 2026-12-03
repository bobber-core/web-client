
// import { Page } from '/lib/bobber/control/page/index.js';


import bobber from '/lib/bobber/bobber.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';


//import sheet from './index.css' with { type: 'css' };

//document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


let scopeNameClass = 'Page';


class Layers{

	#list = [];

	#activeLayer = null;

	add( node ) {

		if( !node ) return;

		let weakNodeRef = new WeakRef( node );

		this.remove( node );

		this.#list.push( weakNodeRef );

		this.#activeLayer = weakNodeRef;

	}

	remove( node ){

		let lastLayer = null;

		this.#list = this.#list.filter( weakLayerRef => {

			let layerNode = weakLayerRef.deref();

			if( !layerNode || !layerNode.isConnected ) return false;

			if( layerNode === node ) return false;

			lastLayer = weakLayerRef;

			return true;

		});

		this.#activeLayer = lastLayer;

	}

	get active(){

		let layerNode = this.#activeLayer?.deref();

		if( layerNode?.isConnected ){

			return layerNode;

		}else{

			this.remove( layerNode );

			return this.#activeLayer?.deref() || document.body;

		}

	}

}

class Page extends BaseControl {


	static layers = new Layers(); // body, dialog


    constructor( prop, opts, parent ){

		super( prop, opts, parent );

    }

	findContainerNodes( contextNode ){

		let { prop } = this;

		contextNode ??= document.querySelector( 'body' );

		let container = this.container = contextNode;

		bobber.nodeContexter.set( container, this );

		return container;

	}

    setContainer( contextNode ){

		let container = this.findContainerNodes( contextNode );

		this.subscribeEventHandlers();

		return container;

	}


	subscribeEventHandlers(){

		this.eventHandlers = new EventHandlers( this.container, this );

	}

}


//console.log( '[ Page:: Инициализация модуля ]' );

export { Page };