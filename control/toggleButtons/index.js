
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

		prop.layout ??= 'segmented';

		super( prop, opts, parent );

		prop.pathData ??= '';

		prop.activeClass ??= 'active';

		for( let item of Object.values( prop.items ) ){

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

		let container = super.getContainer();

		this.wait.controlReady.callWhenReady( () => {

			let value = this.getValue();

			let buttons = Array.from( container.querySelectorAll( ':scope > button' ) );

			let activeButton = buttons.find( button => {

				let context = bobber.nodeContexter.get( button );

				return context?.prop?.value === value;

			});

			if( activeButton ) this.activateButton( activeButton );

			this.subscribeEventHandlers();

		});

		return container;

	}

	getValue(){

		let { prop, opts, value = this.defaultValue } = this;

		let { pathData } = prop;

		if( pathData ){

			value = valueByPath.get( opts, pathData, this.defaultValue );

		}

		return value;

	}

	setValue( value ){

		let { container, prop, opts } = this;

		let { pathData } = prop;

		this.value = value;

		if( pathData ){

			valueByPath.set( opts, pathData, value );

		}

		container.dataset.value = value;

	}

	get defaultValue(){

		let item = Object.values( this.prop.items ).find( s => s.isDefault );

		return item?.value ?? '';

	}

	switchToButton( buttonNode ){

		this.container.querySelectorAll( ':scope > button' ).forEach( s => s.classList.remove( this.prop.activeClass ) );

		this.activateButton( buttonNode );

	}

	activateButton( buttonNode ){

		buttonNode.classList.add( this.prop.activeClass );

		let context = bobber.nodeContexter.get( buttonNode );

		this.container.dataset.value = context?.prop?.value ?? '';

	}

	getNextButtonControl( currentButtonNode ){

		let { controlsList } = this;

		if( core.isEmpty( controlsList ) ) return null;

		let currentIndex = controlsList.findIndex( s => s.container === currentButtonNode );

		let nextIndex = ( currentIndex + 1 ) % controlsList.length;

		return controlsList[ nextIndex ];

	}

	subscribeEventHandlers(){

		let { prop, container } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		handlers.button( prop.name, 'click', ( button ) => {

			if( button.closest( '.btn-group' ) !== container ) return;

			let control = bobber.nodeContexter.get( button );

			if( !control ) return;

			if( prop.layout === 'single' ){

				let nextControl = this.getNextButtonControl( button );

				if( nextControl ){

					control = nextControl;

					button = nextControl.container;

				}

			}

			this.setValue( control.prop.value );

			this.switchToButton( button );

		}, this, scopeNameClass );

	}

}


bobber.controls.register( 'toggleButtons', ToggleButtons );

export { ToggleButtons };



/* Описание, Примеры, Examples

	items: {

		// 1. Сегментированный переключатель (табы / режимы) с бейджем
		workspaceTabs: {
			name: 'workspaceTabs',
			type: 'toggleButtons',
			layout: 'segmented',					// -> Вариант отображения (data-layout): 'segmented' (по умолчанию, общая капсула), 'single' (одна кнопка по кругу), 'inline' (отдельные кнопки в ряд)
			pathData: 'data.workspaceTab',
			itemsAttr: {
				type: 'button'
			},
			items: {
				prompt: {
					title: 'Промпт',
					value: 'prompt'
				},
				comfy: {
					title: 'Генерация ComfyUI',
					value: 'comfy',
					badge: 0,
					isDefault: true
				}
			}
		},

		// 2. Одиночная плавающая кнопка переключения по кругу (layout: 'single')
		view: {
			name: 'view-toggle',
			type: 'toggleButtons',
			layout: 'single',
			itemsAttr: {
				type: 'button',
				layout: 'overlay',
				isDefault: false
			},
			items: {
				list: {
					tooltip: "Отображать списком",
					isDefault: true,
					icon: 'bi-list-ul',
					value: "list"
				},
				graph: {
					tooltip: "Отображать графом",
					icon: 'bi-diagram-3',
					value: "graph"
				}
			}
		}

	}

*/