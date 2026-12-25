
// import { BooleanSwitch } from '/lib/bobber/control/booleanSwitch/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'BooleanSwitch';

class BooleanSwitch extends BaseControl {

	nodes = {
		legend: null,
		body: null,
		btnOn: null,
		btnOff: null
	};

	#value = null;

	constructor( prop, opts, parent ){

		super( prop, opts, parent );

		this.wait.controlReady.incOne();

		if( 'path_data' in prop ) prop.pathData ??= prop.path_data;
		if( 'readonly' in prop ) prop.readOnly ??= prop.readonly;

		prop.style ??= 'checkbox'; // 'checkbox' | 'switch' | 'toggle'
		prop.labelPosition ??= 'right'; // 'left' | 'right' (для checkbox и switch)
		prop.layout ??= prop.style === 'toggle' ? 'adaptive' : 'inline';
		prop.readOnly ??= false;
		prop.showLegend ??= Boolean( prop?.title );
		prop.pathData ??= prop.name;
		prop.defaultValue = Boolean( prop.defaultValue ?? false );

		if( prop.style === 'switch' ){

			prop.iconOn ??= 'bi-toggle-on';
			prop.iconOff ??= 'bi-toggle-off';

		} else if( prop.style === 'checkbox' ){

			prop.iconOn ??= 'bi-check-square';
			prop.iconOff ??= 'bi-square';

		}

		prop.titleOn ??= 'Да';
		prop.titleOff ??= 'Нет';

		controlCore.registerTwilightProp( 'instanceControl', prop, this );

	}

	buildContainerNodes(){

		if( this.container ) return this.container;

		let { prop, nodes } = this;
		let isToggle = prop.style === 'toggle';

		let container = this.container = controlCore.buildControlContainer( prop, 'div', this );

		container.dataset.style = prop.style;
		container.dataset.labelPosition = prop.labelPosition;
		container.setAttribute( 'data-layout', prop.layout );

		if( prop.className ) container.classList.add( ...prop.className.trim().split( /\s+/ ) );

		if( prop.readOnly ){

			container.setAttribute( 'readonly', '' );

		} else if( !isToggle ){

			container.setAttribute( 'role', prop.style === 'switch' ? 'switch' : 'checkbox' );
			container.setAttribute( 'tabindex', '0' );

		}


		if( prop.showLegend && prop.title ){

			let legendNode = nodes.legend = controlCore.buildControlArea( 'legend', 'div', this );
			let labelNode = document.createElement( 'label' );
			labelNode.textContent = isToggle ? `${prop.title}:` : prop.title;
			legendNode.append( labelNode );
			container.append( legendNode );

		}

		let bodyNode = nodes.body = controlCore.buildControlArea( 'body', 'div', this );

		let btnOn = nodes.btnOn = controlCore.buildControlButton({
			role: 'switch-on',
			icon: prop.iconOn,
			title: prop.titleOn
		}, this );
		btnOn.dataset.value = 'true';

		let btnOff = nodes.btnOff = controlCore.buildControlButton({
			role: 'switch-off',
			icon: prop.iconOff,
			title: prop.titleOff
		}, this );
		btnOff.dataset.value = 'false';

		bodyNode.append( btnOn, btnOff );
		container.append( bodyNode );

		this.#value = this.dataValue;
		this.syncDisplayValue();

		return container;

	}

	getContainer(){

		let container = this.buildContainerNodes();

		this.subscribeEventHandlers();

		this.initModifiers();

		this.wait.controlReady.doneOne();

		return container;

	}

	subscribeEventHandlers(){

		let { prop, container } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		handlers.button( 'switch-on', 'pointerdown', ( btn, ctx ) => {

			if( btn.closest( '[data-control][data-type="bobber.booleanSwitch"]' ) !== container || prop.readOnly ) return;
			ctx.originalEvent.preventDefault();

		}, this, scopeNameClass );

		handlers.button( 'switch-off', 'pointerdown', ( btn, ctx ) => {

			if( btn.closest( '[data-control][data-type="bobber.booleanSwitch"]' ) !== container || prop.readOnly ) return;
			ctx.originalEvent.preventDefault();

		}, this, scopeNameClass );

		handlers.button( 'switch-on', 'click', btn => {

			if( btn.closest( '[data-control][data-type="bobber.booleanSwitch"]' ) !== container || prop.readOnly ) return;

			if( prop.style === 'toggle' ){

				this.commitValue( true, 'click' );

			} else {

				this.toggle( 'click' );

			}

			this.focus();

		}, this, scopeNameClass );

		handlers.button( 'switch-off', 'click', btn => {

			if( btn.closest( '[data-control][data-type="bobber.booleanSwitch"]' ) !== container || prop.readOnly ) return;

			if( prop.style === 'toggle' ){

				this.commitValue( false, 'click' );

			} else {

				this.toggle( 'click' );

			}

			this.focus();

		}, this, scopeNameClass );

		handlers.area( 'legend', 'click', area => {

			if( area.closest( '[data-control][data-type="bobber.booleanSwitch"]' ) !== container || prop.readOnly ) return;
			if( prop.style === 'toggle' ) return;

			this.toggle( 'click' );

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'keydown', ( el, ctx ) => {

			if( el !== container || prop.readOnly || prop.style === 'toggle' ) return;

			let e = ctx.originalEvent;
			if( e.key !== ' ' && e.key !== 'Enter' ) return;

			e.preventDefault();
			this.toggle( 'keydown' );

		}, this, scopeNameClass );

	}

	toggle( reason = 'programmatic' ){

		if( this.prop.readOnly ) return;

		this.commitValue( !this.value, reason );

	}

	commitValue( nextValue, reason = 'programmatic' ){

		let finalValue = Boolean( nextValue );
		let initialValue = this.value;

		if( finalValue === initialValue ) return;

		this.setDataValue( finalValue, true );

		let detail = {
			control: this,
			name: this.prop.name,
			reason,
			finalValue,
			value: finalValue,
			displayValue: this.displayValue,
			initialValue
		};

		EventHandlers.emit( this.container, 'data-changing', detail );

		core.queueMacrotask( () => {

			if( this.container ){

				EventHandlers.emit( this.container, 'data-changed', detail );

			}

		});

	}

	setDataValue( value, syncDisplay = false ){

		let boolVal = Boolean( value );

		valueByPath.set( this.opts, this.prop.pathData, boolVal );

		this.setValue( boolVal, syncDisplay );

	}

	setValue( value, syncDisplay = false ){

		this.#value = Boolean( value );

		if( syncDisplay ){

			this.syncDisplayValue();

		}

	}

	syncDisplayValue(){

		let { container, nodes, prop } = this;
		if( !container ) return;

		let checked = Boolean( this.value );
		let hadFocusInside = container.contains( document.activeElement );

		container.classList.toggle( 'checked', checked );
		container.dataset.value = String( checked );

		nodes.btnOn?.classList.toggle( 'active', checked );
		nodes.btnOff?.classList.toggle( 'active', !checked );

		if( hadFocusInside && !prop.readOnly ){

			if( prop.style === 'toggle' ){

				let activeBtn = checked ? nodes.btnOn : nodes.btnOff;
				activeBtn?.focus?.();

			} else {

				container.focus();

			}

		}

	}


	get dataValue(){

		let raw = valueByPath.get( this.opts, this.prop.pathData, undefined );

		if( core.isNil( raw ) || raw === '' ) return this.prop.defaultValue;

		return Boolean( raw );

	}

	get value(){

		return core.isNil( this.#value ) ? this.dataValue : this.#value;

	}

	get displayValue(){

		return this.value ? this.prop.titleOn : this.prop.titleOff;

	}

	get displayIcon(){

		return this.value ? this.prop.iconOn : this.prop.iconOff;

	}

	focus(){

		if( this.prop.style === 'toggle' ){

			let activeBtn = this.value ? this.nodes.btnOn : this.nodes.btnOff;
			activeBtn?.focus?.();

		} else {

			this.container?.focus?.();

		}

	}

	clear(){

		if( this.prop.readOnly ) return;

		this.commitValue( this.prop.defaultValue, 'clear' );

	}

	switchOpts( newOpts, withDependencies, applyCallbacks = [] ){

		let dataValue = Boolean( this.dataValue );

		applyCallbacks.push( () => {

			this.setDataValue( dataValue, true );

		});

		super.switchOpts( newOpts, withDependencies, applyCallbacks );

	}

}


bobber.controls.register( 'bobber.booleanSwitch', BooleanSwitch );


console.log( '[ BooleanSwitch:: Инициализация модуля ]' );

export { BooleanSwitch };


/* Описание, Примеры, Examples

	=============================================================================
	СПЕЦИФИКАЦИЯ КОНТРОЛА ( bobber.booleanSwitch )
	=============================================================================
	Лёгкий атомарный контрол булевого выбора (true / false) без фазы входа
	в редактирование. Всегда хранит в opts строго boolean (true или false).

	ОСНОВНЫЕ СВОЙСТВА PROP:
	- name: string						-> Имя контрола
	- type: 'bobber.booleanSwitch'		-> Тип контрола
	- title: string						-> Текст подписи (для checkbox/switch) или заголовок в легенде (для toggle)
	- pathData: string					-> Путь к булевому значению в opts (по умолчанию prop.name)
	- defaultValue: boolean				-> Значение по умолчанию при отсутствии данных в opts (по умолчанию false)
	- style: string						-> Визуальный режим: 'checkbox' (по умолчанию) | 'switch' | 'toggle'
	- labelPosition: string				-> Положение подписи для 'checkbox' и 'switch': 'right' (по умолчанию) | 'left'
	- layout: string					-> Раскладка легенды для 'toggle': 'adaptive' (по умолчанию) | 'inline' | 'stacked'
	- iconOn / iconOff: string			-> Классы иконок для true / false (по умолчанию bi-check-square-fill / bi-square, для switch: bi-toggle-on / bi-toggle-off)
	- titleOn / titleOff: string		-> Подписи кнопок для режима 'toggle' и displayValue (по умолчанию 'Да' / 'Нет')
	- showLegend: boolean				-> Выводить ли подпись/заголовок (по умолчанию Boolean( prop.title ))
	- readOnly: boolean					-> Запрет переключения


	ПРИМЕР 1 ( Классический чекбокс с подписью справа ):
	isActive: {
		name: 'isActive',
		type: 'bobber.booleanSwitch',
		title: 'Активная запись',
		pathData: 'data.isActive'
	}

	ПРИМЕР 2 ( Современный тумблер switch с подписью слева ):
	notifications: {
		name: 'notifications',
		type: 'bobber.booleanSwitch',
		style: 'switch',
		labelPosition: 'left',
		title: 'Получать уведомления',
		pathData: 'data.notifications'
	}

	ПРИМЕР 3 ( Сегментированные кнопки Да / Нет или Вкл / Выкл ):
	autoSync: {
		name: 'autoSync',
		type: 'bobber.booleanSwitch',
		style: 'toggle',
		layout: 'adaptive',
		title: 'Автосинхронизация',
		titleOn: 'Вкл',
		titleOff: 'Выкл',
		iconOn: '',
		iconOff: '',
		pathData: 'data.autoSync'
	}

*/
