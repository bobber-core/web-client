
// import { ProgressBar } from '/lib/bobber/control/progressBar/index.js';


import bobber from '/lib/bobber/bobber.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


let scopeNameClass = 'ProgressBar';

class ProgressBar extends BaseControl {

	nodes = {
		progress: null
	};

	constructor( prop, opts, parent ){

		super( prop, opts, parent );

		this.prop.pathData ??= this.prop.name;
		this.prop.pathTotalData ??= `${this.prop.name}Total`;

	}

	getContainer(){

		if ( this.container ) return this.container;

		let { prop, nodes } = this;


		let container = this.container = document.createElement( 'div' );

		container.className = 'control';

		container.dataset.name = prop.name;
		container.dataset.type = prop.type;

		if( 'className' in prop ) container.classList.add( prop.className );

		let progressNode = nodes.progress = document.createElement( 'progress' );

		progressNode.setAttribute( 'max', 100 );
		
		container.append( progressNode );


		let initialValue = this.getData();
		progressNode.value = parseFloat( initialValue ) || 0;

		bobber.nodeContexter.set( container, this );

		return container;

	}

	getData(){

		let { prop, opts } = this;

		return valueByPath.get( opts, prop.pathData, 0 );

	}

	getTotalData(){

		let { prop, opts } = this;

		return valueByPath.get( opts, prop.pathTotalData, 0 );

	}

	freshDisplay(){

		if ( !this.container ) return;

		let { prop, nodes } = this;

		let total = this.getTotalData();

		let value = this.getData();

		let percentage = 0;

		if( total ){
			
			percentage = Math.round( ( value / total ) * 100 );
			
		}

		nodes.progress.value = parseFloat( percentage ) || 0;

	}

}

{ // Пример использования

	//	let items = {
	//
	//		progress: {
	//			name: "importProgress",
	//			type: "progressBar",
	//			pathTotalData: 'importProgressTotal',
	//			pathData: 'importProgress',
	//		}
	//
	//	};
	//
	// Данные меняются в скрипте, после чего вызывается метод перерисовки
	//
	//		importProgress++;
	//
	//		progressBarControl?.freshDisplay();
	//
	//
	//
	//
	
	
}



bobber.controls.register( 'progressBar', ProgressBar );

export { ProgressBar };