
//import controlCore from '/lib/bobber/control/controlCore.js';


import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';


"use strict";

let controlCore = {

	getIconNode( name ){

		let node = document.createElement( 'i' );

		if( name ){

			if( name.startsWith( 'glyphicon' ) ){

				node.className = `glyphicon ${name}`;

			}

			if( name.startsWith( 'bi-' ) ){

				node.className = `bi ${name}`;

			}

		}

		return node;

	},

	buildControlContainer( prop, tagName, control ){

		let node = document.createElement( tagName );


		node.dataset.control = prop.name;

		node.dataset.type = prop.type;


        bobber.nodeContexter.set( node, control );

		return node;

	},

	buildControlButton( config, control ){

		let node = document.createElement( 'button' );

		node.setAttribute( 'tabindex', '-1' );

		let { icon, role, mode, name, layout, className, title, tooltip, badge, check, visible } = config ?? {};

		if( name ) node.setAttribute( 'name', name );

		if( layout ) node.dataset.layout = layout;

		if( className ) node.className = className;

		if( tooltip ) node.setAttribute( 'title', tooltip );

		if( role ) node.dataset.role = role;

		if( mode ) node.dataset.mode = mode;

		if( check ) node.classList.add( 'active' );

		if( visible === false ) node.classList.add( 'hidden' );

		let hasIcon = Boolean( icon );
		let hasTitle = title !== undefined && title !== null && title !== '';
		let hasBadge = badge !== undefined && badge !== null && badge !== '';

		if( hasIcon ){

			node.append( this.getIconNode( icon ) );

		}

		if( hasTitle ){

			if( hasIcon || hasBadge ){

				let span = document.createElement( 'span' );

				span.textContent = title;

				node.append( span );

			} else {

				node.textContent = title;

			}

		}

		if( hasBadge ){

			let badgeNode = document.createElement( 'span' );

			badgeNode.className = 'badge';

			badgeNode.textContent = badge;

			node.append( badgeNode );

		}

		if( control ) bobber.elementInstances.set( node, control );

		return node;

	},

	buildControlArea( areaName, tagName, control ){

		let node = document.createElement( tagName );

		node.dataset.area = areaName;

		if( control ) bobber.elementInstances.set( node, control );

		return node;

	},

	compileTemplateFunction( data, template ){

		// Возвращаем функцию, которая принимает объект data
		// и выполняет строку как шаблонный литерал JS

		let f = new Function( data, `return \`${template}\`;` ); 

		return f;

	},

	displayItems( items, opts, imap, parentNode, payload = {} ){ // Создаёт контейнеры контролов ( getContainer ), вызывается у родителей

		let { parentControl = null, controlsList = [] } = payload;

		if( core.isObject( imap ) ){

			let tegs = [ 'section', 'fieldset' ];

			Object.keys( imap ).forEach( key => {

				let selectors = key.split( /[._]/ );

				let teg = 'div';

				let classes = [];

				selectors.forEach( s => {

					let selector = s.trim();

					if( tegs.includes( selector ) ){

						teg = selector;

					} else {

						classes.push( selector );

					}

				});

				let node = document.createElement( teg );

				if( classes.length ){

					node.className = classes.join( ' ' );

				}

				parentNode.append( node );

				controlCore.displayItems( items, opts, imap[key], node, { parentControl, controlsList } );

			});

		} else

		if( core.isArray( imap )  ){

			imap.forEach( elem => {

				controlCore.displayItems( items, opts, elem, parentNode, { parentControl, controlsList } );

			});

		} else

		if( core.isString( imap ) ){

			let item = items[ imap ];

			if ( !item ) return controlsList;

			if ( item[ '_control' ] ) delete item._control; // совместимость с fjs
			if ( item[ 'instanceControl' ] ) delete item.instanceControl;


			let Control = bobber.controls.get( item.type, ( Control ) => {

				control?.replaceWith?.( Control );

			});

			let control = new Control( item, opts, parentControl );

			controlsList.push( control );

			let container = null;

			if( control.getContainer ){

				container = control.getContainer();

			} else

			if( control.getControl ){

				container = control.getControl();

			} else

			if( control.get_control ){

				container = control.get_control();

			}

			if ( container ) {

				let controlNode = container.jquery ? container[ 0 ] : container;

				parentNode.append( controlNode );

			}

		}

		return controlsList;

	},

	attachItems( items, opts, contextNode, payload = {} ){ // Подключает контейнеры контролов ( setContainer ), вызывается у родителей

		let { parentControl = null, controlsList = [] } = payload;

		contextNode ??= document.querySelector( 'body' );

		if( !items ) return controlsList;

		for( let item of Object.values( items ) ){ // Обход элементов массива

			try {

				let Control = bobber.controls.get( item.type );

				let control = new Control( item, opts, parentControl );

				controlsList.push( control );

				if( control.setContainer ){

					control.setContainer( contextNode );

				} else

				if ( control.set_control ) {

					control.set_control( contextNode );

				}

			} catch( error ) {

				console.error( `[ controlCore.attachItems ] Не задан конструктор контрола: ${item.type}`, error );

			}

		}

		return controlsList;

	},

	registerTwilightProp( name, prop, value, configurable = true ){ // Устанавливает скрытое свойство в prop для связи с инстансом класса и подобных вещей

		Object.defineProperty( prop, name, {

			value,

			writable: true,

			enumerable: false,

			configurable

		}); 

	},

	async withHeadlessControls( items, opts, callback, payload = {} ){

		let { parentControl = null, exclude = [], prepareItem = null } = payload;

		if( !items ) return await callback?.( [] );

		let rawList = Array.isArray( items ) ? items : Object.values( items );

		let controls = [];

		try {

			await Promise.all(

				rawList.map( async ( rawItem, index ) => {

					if( !rawItem || rawItem.virtual ) return;

					let item = prepareItem ? prepareItem( rawItem ) : rawItem;

					if( !item?.type || exclude.includes( item.name ) ) return;

					await bobber.controls.importPromise( item.type );

					let ControlClass = bobber.controls.get( item.type );

					if( !ControlClass ) return;

					let control = new ControlClass( item, opts, parentControl );

					controls[ index ] = control;

					await control.warmup?.();

				})

			);

			let orderedControls = controls.filter( Boolean );

			return await callback?.( orderedControls );

		} finally {

			controls.forEach( c => c?.disconnect?.() );

		}

	},

	normalizeButtonProp( button ){

		let item = null;

		if( core.isString( button ) ){

			item = { title: button };

		} else {

			item = button;

		}

		item.type = 'button';

		return item;

	}

}

console.log( '[ controlCore:: Инициализация модуля ]' );

export default controlCore;