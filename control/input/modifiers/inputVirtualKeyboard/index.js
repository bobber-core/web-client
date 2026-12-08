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

	#keyboardShown = false;

	#coarseMedia = null;

	constructor( config, control, sequenceNumber ){

		super( config, control, sequenceNumber );

		if( this.control?.prop?.readOnly ) return;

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
			title: 'Показать клавиатуру'
		}, this.control );

		// Ставим слева от кнопки списка или календаря, если они уже есть в fieldGroup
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

			this.#keyboardShown = false;

			if( this.#isCoarsePointer() ){

				this.control.prop.inputMode = 'none';

				if( this.control.nodes.input ){

					this.control.nodes.input.inputMode = 'none';

				}

			} else {

				delete this.control.prop.inputMode;

			}

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-deactivate-editing', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( ctx.isStopped ) return;

			this.#keyboardShown = false;

			if( this.#isCoarsePointer() ){

				this.control.prop.inputMode = 'none';

			} else {

				delete this.control.prop.inputMode;

			}

		}, this, scopeNameClass );

	}

	activateSystemKeyboard(){

		let { control } = this;

		if( !control.isEditing() ){

			control.activateEditing( { reason: 'virtualKeyboard' } );

		}

		core.queueMacrotask( () => {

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

			core.queueMacrotask( () => {

				control.container?.scrollIntoView?.( { behavior: 'smooth', block: 'center' } );

			}, 150 );

		});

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
	и добавляет в fieldGroup кнопку с иконкой клавиатуры слева от кнопок
	списка (list) и календаря (calendar) для принудительного вызова клавиатуры.

	Кнопка присутствует в DOM всегда (если контрол не readOnly), но отображается
	только при @media (pointer: coarse), включая эмуляцию мобильных устройств
	в DevTools браузера.

	Подключается автоматически в attachAutoModifiers() у bobber.input (при наличии
	списка выбора) и bobber.dateInput (при включённом календаре).

*/



/*

// СЛЕДУЮЩИЙ ШАГ //

Бро, надо исправить принцип вывода клавиатуры в мобильном.

Основная суть проблемы. у меня инпут контролы в состоянии покоя отобажают значение в лабел
Когда инпут (простой инпут, реф инпут, дате инпут) подучает фокус, он подменяет лабел на тег инпут
В этот момент на мобилках вылезает клавиатура. вся проблемв в том, что
у рем импута, дате импута и в случае если ест список выбора у обычного открывается селектион поповер-кнопку
и начинается дерготня на экране. привсём притом что в основном для календаря ввод с клавы ненужен вовсе (там из календаря выбор)
у реф тоже в целом бывают случаи когда не нужно вводить просто выбрать из списка, у обычного импута тоже такая ситуация может быть
чтобы этой дергатни небыло я отключил вывод клавиатуры автоматически, и сделал тултип который вываливант кнопку с клавиатурой 
который её вызывает принудительно. но по ряду причин тултип выглядит не спортивно (попвер может перепрыгивать и закрывать этот тултип)
ну и просто смотрица не особо. в связи с этим и думаю будет лучше просто добавить эту кнопку в конец инпута рядом с кнопкой открытия списка (слева)
которую добавляю InputSelectionFromListModifier и кнопкой календаря которую добавляет DateCalendarPickerModifier
Всю пьянку с тултипом удалить, в модификаторе просто настроить вывод кнопки и отработку по ней клика.
Эта кнопка должна подключаться всегда, а отображаться только на мобильных устройствах. в том числе и на компьютере когда переключаем
режимы при тесировании через иснтрументы разработчика





*/
