// import '/lib/bobber/control/input/modifiers/inputVirtualKeyboard/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseModifier } from '/lib/bobber/control/atoms/baseModifier/index.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'Input:VirtualKeyboardModifier';

class InputVirtualKeyboardModifier extends BaseModifier {

	nodes = {
		keyboardBtn: null
	};

	#coarseMedia = null;

	#defaultInputMode = undefined;

	constructor( config, control, sequenceNumber ){

		super( config, control, sequenceNumber );

		if( this.control?.prop?.readOnly ) return;

		this.#defaultInputMode = control.prop.inputMode;

		this.#coarseMedia = window.matchMedia?.( '(pointer: coarse)' ) ?? null;

		if( this.#isCoarsePointer() ){

			control.prop.inputMode = 'none';

		}

		control.wait.controlReady.callWhenReady( () => {

			this.extendControlContainer();

			this.subscribeEventHandlers();

		});

	}

	#isCoarsePointer()
	{

		return this.#coarseMedia?.matches ?? false;

	}

	extendControlContainer(){

		let { fieldGroup } = this.control.nodes;

		if( !fieldGroup ) return;

		let btn = this.nodes.keyboardBtn = controlCore.buildControlButton({
			icon: 'bi-keyboard',
			role: 'virtual-keyboard',
			tooltip: 'Показать клавиатуру'
		}, this.control );

		btn.hidden = true;

		let anchorBtn = fieldGroup.querySelector( '[data-role="list"], [data-role="calendar"]' );

		if( anchorBtn ){

			anchorBtn.before( btn );

		} else {

			fieldGroup.append( btn );

		}

	}

	subscribeEventHandlers(){

		let handlers = this.control.eventHandlers;

		handlers.button( 'virtual-keyboard', 'pointerdown', ( button, ctx ) => {

			if( bobber.elementInstances.get( button ) !== this.control ) return;

			ctx.originalEvent.preventDefault();
			ctx.originalEvent.stopPropagation();

		}, this, scopeNameClass );

		handlers.button( 'virtual-keyboard', 'click', ( button, ctx ) => {

			if( bobber.elementInstances.get( button ) !== this.control ) return;

			ctx.originalEvent.preventDefault();
			ctx.originalEvent.stopPropagation();

			this.activateSystemKeyboard();

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-activate-editing', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( this.#isCoarsePointer() ){

				this.control.prop.inputMode = 'none';

				if( this.control.nodes.input ){

					this.control.nodes.input.inputMode = 'none';

				}

				if( this.nodes.keyboardBtn ){

					this.nodes.keyboardBtn.hidden = false;

				}

			} else {

				this.control.prop.inputMode = this.#defaultInputMode;

				if( this.nodes.keyboardBtn ){

					this.nodes.keyboardBtn.hidden = true;

				}

			}

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-deactivate-editing', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( ctx.isStopped ) return;

			if( this.nodes.keyboardBtn ){

				this.nodes.keyboardBtn.hidden = true;

			}

			if( this.#isCoarsePointer() ){

				this.control.prop.inputMode = 'none';

			} else {

				this.control.prop.inputMode = this.#defaultInputMode;

			}

		}, this, scopeNameClass );

	}

	activateSystemKeyboard(){

		let { control } = this;

		let { input, fieldGroup } = control.nodes;

		if( !input || !fieldGroup ) return;

		let targetMode = this.#defaultInputMode ?? ( control.prop.controlType === 'number' ? 'decimal' : 'text' );

		control.prop.inputMode = targetMode;

		input.inputMode = targetMode;

		// Перещёлкиваем фокус строго внутри fieldGroup в рамках пользовательского клика (важно для iOS Safari)
		fieldGroup.setAttribute( 'tabindex', '0' );
		fieldGroup.focus();

		input.focus();
		fieldGroup.removeAttribute( 'tabindex' );

		if( this.nodes.keyboardBtn ){

			this.nodes.keyboardBtn.hidden = true;

		}

		core.queueMacrotask( () => {

			control.container?.scrollIntoView?.( { behavior: 'smooth', block: 'center' } );

		}, 150 );

	}

	disconnect(){

		this.nodes.keyboardBtn?.remove();

		this.nodes.keyboardBtn = null;

		super.disconnect();

	}

}


bobber.modifiers.register( 'inputVirtualKeyboard', InputVirtualKeyboardModifier );


console.log( '[ InputVirtualKeyboardModifier:: Инициализация модуля ]' );

export default InputVirtualKeyboardModifier;


/* Описание, Примеры, Examples

	=============================================================================
	МОДИФИКАТОР КНОПКИ ВИРТУАЛЬНОЙ КЛАВИАТУРЫ ( inputVirtualKeyboard )
	=============================================================================
	Подавляет автоматический вызов экранной клавиатуры (inputMode = 'none')
	при входе в редактирование на сенсорных устройствах (pointer: coarse)
	и показывает в fieldGroup кнопку с иконкой клавиатуры слева от кнопок
	списка (list) и календаря (calendar) для принудительного вызова клавиатуры.

	Кнопка скрыта в состоянии покоя и после вызова клавиатуры, отображается
	только в режиме редактирования на устройствах с @media (pointer: coarse).

	Подключается автоматически в attachAutoModifiers() у bobber.input (при наличии
	списка выбора) и bobber.dateInput (при включённом календаре).

*/
