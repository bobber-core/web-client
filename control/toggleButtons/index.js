
// import { ToggleButtons } from '/lib/bobber/control/toggleButtons/index.js';


import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { ButtonGroup } from '/lib/bobber/control/buttonGroup/index.js';


let scopeNameClass = 'ToggleButtons';

class ToggleButtons extends ButtonGroup {

	eventHandlers = null;

	constructor( prop, opts, parent ){

        super( prop, opts, parent );

        prop.pathData ??= '';

        prop.activeClass ??= 'active';    // Класс активной кнопки

        prop.itemsAttr ??= {};

		for( let item of Object.values( prop.items ) ){

			for( let [ key, value ] of Object.entries( prop.itemsAttr) ){

				item[ key ] ??= value;

			}

			item.name = prop.name;

		}

    }

	buildContainerNodes(){

		let { prop } = this;

		let container = super.getContainer();

        if( prop.mode === 'single' ){

			container.classList.add( 'single', 'gap' ); 

		}

		let value = this.getValue();

		let buttons = Array.from( container.querySelectorAll( 'button' ) );

		let activeButton = buttons.find( button => {

			let context = bobber.nodeContexter.get( button );

			return context.prop.value === value;

		});

		if( activeButton ) this.activateButton( activeButton );

		return container;

	}

    getContainer(){

		let container = this.buildContainerNodes();

		this.subscribeEventHandlers();

        return container;

    }

	getValue(){

		let { prop, opts, value = this.defaultValue } = this;

		let { pathData } = prop;

		if( pathData ){

			value = valueByPath.get( pathData, opts, this.defaultValue );

		}

		return value;

	}

    setValue( value ){

        let { container, prop, opts } = this;

		let { pathData } = prop;

        this.value = value;

		if( pathData ){

			valueByPath.set( pathData, opts, value );

		}

        container.dataset.value = value;

    }

	get defaultValue(){

		let item = Object.values( this.prop.items ).find( s => s.isDefault );

		return item?.value ?? '';

	}

	switchToButton( buttonNode ){

		this.container.querySelectorAll( 'button' ).forEach( s => s.classList.remove( this.prop.activeClass ) );

		this.activateButton( buttonNode );

	}

	activateButton( buttonNode ){
		
		buttonNode.classList.add( this.prop.activeClass );

		let context = bobber.nodeContexter.get( buttonNode );

		this.container.dataset.value = context.prop.value ?? '';

	}

	getNextButtonControl( currentButtonNode ){

		let { controlsList } = this;

		if( core.isEmpty( controlsList ) ) return null;

		let currentIndex = controlsList.findIndex( s => s.container === currentButtonNode );

		let nextIndex = ( currentIndex + 1 ) % controlsList.length;

		return controlsList[ nextIndex ];

	}

	subscribeEventHandlers(){

		let { prop, container, eventHandlers } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		handlers.button( prop.name, 'click', ( button ) => {

			let control = bobber.nodeContexter.get( button );

			if( !control ) return;

			if( prop.mode === 'single' ){

				let nextControl = this.getNextButtonControl( button );

				if( nextControl ){

					control = nextControl;

					button = nextControl.container;

				}

			}

			this.setValue( control.prop.value );

			this.switchToButton( button );

		}, this, scopeNameClass  );

	}

}


bobber.controls.register( 'toggleButtons', ToggleButtons );

export { ToggleButtons };


/* Описание, Примеры, Examples

items: {

	view: {
		name: 'view-toggle',
		type: 'toggleButtons',
		mode: 'single',								// -> Варианты single, undefined. Отображение. Если не указан то кнопки будут выводиться через gap. Если single, то кнопки будет переключаться по очереди. default: undefined
		itemsAttr: {								// -> Тут задаются общие для всех кнопок свойства
			type: 'button',
			isDefault: false,
			className: "btn btn-overlay"
		},
		items: {									// -> В items, перечисляются кнопки и индивидуальные свойства
			list: {
				tooltip: "Отображать списком",
				isDefault: true,
				icon: 'bi-list-ul',
				value: "list",						// -> Значение, которое будет установлено в контрол ( instance, pathData, dataset ) при выборе кнопки
			},
			graph: {
				tooltip: "Отображать графом",
				icon: 'bi-diagram-3',
				value: "graph"
			}
		}
	}

*/