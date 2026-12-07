// import '/lib/bobber/control/input/modifiers/inputVirtualKeyboard/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseModifier } from '/lib/bobber/control/atoms/baseModifier/index.js';

import { Tooltip } from '/lib/bobber/control/tooltip/index.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'Input:VirtualKeyboardModifier';

class InputVirtualKeyboardModifier extends BaseModifier {

	tooltip = null;

	#keyboardShown = false;

	constructor( config, control, sequenceNumber ){

		super( config, control, sequenceNumber );

		// На время дебага на ноуте — true; в проде переключить на false
		config.allowDesktopDebug ??= true;

		if( !this.isEnabled() ) return;

		control.prop.inputMode = 'none';

		control.wait.controlReady.callWhenReady( () => {

			this.subscribeEventHandlers();

		});

	}

	isEnabled(){

		if( this.control?.prop?.readOnly ) return false;

		if( this.config.allowDesktopDebug ) return true;

		return window.matchMedia?.( '(pointer: coarse)' )?.matches ?? false;

	}

	subscribeEventHandlers(){

		let handlers = this.control.eventHandlers;

		handlers.control( `${this.name}`, 'input-activate-editing', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			this.#keyboardShown = false;

			this.control.prop.inputMode = 'none';

			this.showKeyboardPopover();

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-deactivate-editing', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( ctx.isStopped ) return;

			this.#keyboardShown = false;

			this.control.prop.inputMode = 'none';

			this.closeKeyboardPopover();

		}, this, scopeNameClass );

	}

	showKeyboardPopover(){

		if( this.tooltip || this.#keyboardShown ) return;

		let anchorNode = this.control.nodes.fieldGroup;

		if( !anchorNode ) return;

		let tooltipProp = {
			id: `tooltip-vkb-${this.control.prop.name}-${this.control.instanceId}`,
			placement: this.config.placement ?? 'top-end',
			className: 'is-virtual-keyboard',
			backdropLocked: false
		};

		let open = ( e ) => {

			let { tooltip } = e;

			let { signal } = tooltip.eventControl;

			let main = tooltip.nodes.main;

			let btn = controlCore.buildControlButton({
				icon: 'bi-keyboard',
				role: 'virtual-keyboard',
				title: 'Показать клавиатуру'
			});

			btn.addEventListener( 'pointerdown', ev => {

				ev.preventDefault();
				ev.stopPropagation();

			}, { signal } );

			btn.addEventListener( 'click', ev => {

				ev.preventDefault();
				ev.stopPropagation();

				this.activateSystemKeyboard();

			}, { signal } );

			main.append( btn );

		};

		let close = () => {

			this.tooltip = null;

		};

		this.tooltip = Tooltip.show( tooltipProp, { open, close }, anchorNode );

	}

	closeKeyboardPopover(){

		if( !this.tooltip ) return;

		let instance = this.tooltip;

		this.tooltip = null;

		instance.close( 'programmatic' );

	}

	activateSystemKeyboard(){

		let { control } = this;

		let { input, fieldGroup } = control.nodes;

		if( !input || !fieldGroup ) return;

		this.#keyboardShown = true;

		let targetMode = control.prop.controlType === 'number' ? 'decimal' : 'text';

		control.prop.inputMode = targetMode;

		input.inputMode = targetMode;

		// Перещёлкиваем фокус строго внутри fieldGroup, чтобы не триггернуть focusout контрола
		fieldGroup.setAttribute( 'tabindex', '0' );
		fieldGroup.focus();

		input.focus();
		fieldGroup.removeAttribute( 'tabindex' );

		this.closeKeyboardPopover();

		core.queueMacrotask( () => {

			control.container?.scrollIntoView?.( { behavior: 'smooth', block: 'center' } );

		}, 150 );

	}

	disconnect(){

		this.closeKeyboardPopover();

		super.disconnect();

	}

}


bobber.modifiers.register( 'inputVirtualKeyboard', InputVirtualKeyboardModifier );


console.log( '[ InputVirtualKeyboardModifier:: Инициализация модуля ]' );

export default InputVirtualKeyboardModifier;


/* Описание, Примеры, Examples

	=============================================================================
	МОДИФИКАТОР ПЛАВАЮЩЕЙ КНОПКИ ВИРТУАЛЬНОЙ КЛАВИАТУРЫ ( inputVirtualKeyboard )
	=============================================================================
	Подавляет автоматический вызов экранной клавиатуры (inputMode = 'none')
	при входе в редактирование и выводит компактный поповер-кнопку с иконкой
	клавиатуры над полем ввода (через Tooltip).
	Подключается автоматически по событию control-modifiers-ready из
	inputSelectionFromList и dateCalendarPicker.

	Параметры config:
	- allowDesktopDebug: boolean (default: true) — показывать кнопку на десктопе для отладки;
	  при false срабатывает только на устройствах с pointer: coarse.
	- placement: string (default: 'top-end') — позиция поповера относительно fieldGroup.

*/
