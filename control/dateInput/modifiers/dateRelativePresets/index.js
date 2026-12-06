// import '/lib/bobber/control/dateInput/modifiers/dateRelativePresets/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseModifier } from '/lib/bobber/control/atoms/baseModifier/index.js';

import { dateUtils } from '/lib/bobber/control/dateInput/dateUtils.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


const DEFAULT_PRESETS_BY_FORMAT = {

	date: [
		'today',			// Сегодня
		'yesterday',		// Вчера
		'tomorrow',			// Завтра
		'startOfWeek',		// Начало недели
		'endOfWeek',		// Конец недели
		'startOfMonth',		// Начало месяца
		'endOfMonth',		// Конец месяца
		'startOfYear',		// Начало года
		'endOfYear'			// Конец года
	],

	datetime: [
		'startOfToday',		// Начало дня
		'endOfToday',		// Конец дня
		'startOfMonth',		// Начало месяца
		'endOfMonth',		// Конец месяца
		'startOfYear',		// Начало года
		'endOfYear'			// Конец года
	],

	month: [
		'startOfMonth',		// Начало месяца
		'endOfMonth',		// Конец месяца
		'startOfYear',		// Начало года
		'endOfYear'			// Конец года
	],

	year: [
		'startOfYear',		// Начало года
		'endOfYear'			// Конец года
	]

};


let scopeNameClass = 'DateInput:RelativePresetsModifier';

class DateRelativePresetsModifier extends BaseModifier {

	tokens = [];

	#baseMethods = {};

	constructor( config, control, sequenceNumber ){

		super( config, control, sequenceNumber );

		let format = control.prop.format ?? 'date';

		if( Array.isArray( config.presets ) ){

			this.tokens = config.presets.filter( t => dateUtils.isRelativeToken( t ) );

		} else {

			this.tokens = ( DEFAULT_PRESETS_BY_FORMAT[ format ] ?? [] )
				.filter( t => dateUtils.isRelativeToken( t ) );

		}

		this.#decorateControl();

		control.wait.controlReady.callWhenReady( () => {

			this.subscribeEventHandlers();

		});

	}

	#decorateControl()
	{

		let { control } = this;

		this.#baseMethods = {
			getDisplayValue: control.getDisplayValue.bind( control ),
			normalizeValue:  control.normalizeValue.bind( control ),
			validate:        control.validate.bind( control ),
			filterInput:     control.filterInput.bind( control )
		};

		control.getDisplayValue = ( value ) => {

			if( core.isEmpty( value ) ) return '';

			if( dateUtils.isRelativeToken( value ) ){

				return dateUtils.getRelativePreset( value ).title;

			}

			return this.#baseMethods.getDisplayValue( value );

		};

		control.normalizeValue = ( value ) => {

			if( core.isEmpty( value ) ) return '';

			let str = String( value ).trim();

			let token = dateUtils.parseRelativeToken( str, this.tokens );

			if( token ) return token;

			return this.#baseMethods.normalizeValue( str );

		};

		control.validate = ( value = control.value ) => {

			let rawStr = String( value ?? '' ).trim();

			if( rawStr === '' ) return true;

			if( dateUtils.parseRelativeToken( rawStr, this.tokens ) ) return true;

			return this.#baseMethods.validate( rawStr );

		};

		control.filterInput = ( val ) => {

			if( core.isFilled( this.tokens ) ) return val;

			return this.#baseMethods.filterInput( val );

		};

		control.getResolvedValue = ( baseDate = new Date() ) => {

			let raw = control.dataValue;

			if( core.isEmpty( raw ) ) return '';

			if( dateUtils.isRelativeToken( raw ) ){

				return dateUtils.resolveRelativeIso( raw, control.prop.format ?? 'date', baseDate ) ?? '';

			}

			return raw;

		};

		Object.defineProperty( control, 'resolvedValue', {
			configurable: true,
			get(){
				return control.getResolvedValue();
			}
		});

	}

	addTokens( extraTokens = [] ){

		let valid = extraTokens.filter( t => dateUtils.isRelativeToken( t ) );

		if( valid.length ){

			this.tokens = [ ...new Set( [ ...this.tokens, ...valid ] ) ];

		}

	}

	subscribeEventHandlers(){

		let handlers = this.control.eventHandlers;

		handlers.control( `${this.name}`, 'calendar-picker-rendered', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			let { pickerNode } = ctx.originalEvent.detail;

			if( !pickerNode || !this.tokens.length ) return;

			this.control.modifiers?.dateCalendarPicker?.addAction( 'selectRelativePreset', btn => {

				this.selectRelativePreset( btn );

			});

			this.renderPresetsBar( pickerNode );

		}, this, scopeNameClass );

	}

	renderPresetsBar( pickerNode ){

		let bar = controlCore.buildControlArea( 'relative-presets', 'div' );

		let currentVal = String( this.control.dataValue ?? '' ).trim();

		for( let token of this.tokens ){

			let preset = dateUtils.getRelativePreset( token );
			if( !preset ) continue;

			let btn = document.createElement( 'button' );
			btn.type = 'button';
			btn.name = 'selectRelativePreset';
			btn.dataset.role = 'selectRelativePreset';
			btn.dataset.token = token;
			btn.textContent = preset.title;

			let resolvedIso = dateUtils.resolveRelativeIso( token, this.control.prop.format ?? 'date' );
			if( resolvedIso ){

				btn.title = this.control.formatConfig.format( resolvedIso, this.control.prop );

			}

			if( currentVal === token ){

				btn.classList.add( 'is-selected' );

			}

			bar.append( btn );

		}

		pickerNode.append( bar );

	}

	selectRelativePreset( btn ){

		let token = btn.dataset.token;

		if( !token || !dateUtils.isRelativeToken( token ) ) return;

		let displayStr = this.control.getDisplayValue( token );

		this.control.setValue( displayStr, true );

		this.control.deactivateEditing( { reason: 'selectRelativePreset', value: token } );

	}

	disconnect(){

		let { control } = this;

		if( control ){

			delete control.getDisplayValue;
			delete control.normalizeValue;
			delete control.validate;
			delete control.filterInput;
			delete control.getResolvedValue;
			delete control.resolvedValue;

		}

		this.#baseMethods = {};

		super.disconnect();

	}

}

bobber.modifiers.register( 'dateRelativePresets', DateRelativePresetsModifier );


console.log( '[ DateRelativePresetsModifier:: Инициализация модуля ]' );

export default DateRelativePresetsModifier;

/* Описание, Примеры, Examples

	=============================================================================
	МОДИФИКАТОР ОТНОСИТЕЛЬНЫХ ДАТ ( dateRelativePresets )
	=============================================================================
	Декорирует инстанс bobber.dateInput, добавляя поддержку динамических токенов
	('today', 'tomorrow', 'startOfMonth', 'endOfMonth' и др.) в отображении,
	парсинге ручного ввода, валидации и вычислении актуальной ISO-даты.

	Методы модификатора:
	- modifier.addTokens( string[] ) — расширяет список допустимых токенов на лету.

	Методы, добавляемые на инстанс контрола:
	- control.getResolvedValue( baseDate = new Date() ) — возвращает вычисленную ISO-дату.
	- control.resolvedValue — геттер для получения вычисленной ISO-даты на текущий момент.

*/