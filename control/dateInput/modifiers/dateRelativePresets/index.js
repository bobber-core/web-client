// import '/lib/bobber/control/dateInput/modifiers/dateRelativePresets/index.js';

import bobber from '/lib/bobber/bobber.js';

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
		'startOfYear', 		// Начало года
		'endOfYear'			// Конец года
	],


	year: [
		'startOfYear',		// Начало года
		'endOfYear'			// Конец года
	]

};



let scopeNameClass = 'DateInput:RelativePresetsModifier';

class DateRelativePresetsModifier extends BaseModifier {

	nodes = {
		bar: null
	};

	tokens = [];

	constructor( config, control, sequenceNumber ){

		super( config, control, sequenceNumber );

		let format = control.prop.format ?? 'date';

		if( Array.isArray( config.presets ) ){

			this.tokens = config.presets.filter( t => dateUtils.isRelativeToken( t ) );

		} else {

			this.tokens = ( DEFAULT_PRESETS_BY_FORMAT[ format ] ?? [] )
				.filter( t => dateUtils.isRelativeToken( t ) );

		}

		// Передаём активные токены контролу для parse/format
		control.relativePresetTokens = this.tokens;

		control.wait.controlReady.callWhenReady( () => {

			this.subscribeEventHandlers();

		});

	}

	subscribeEventHandlers(){

		let handlers = this.control.eventHandlers;

		handlers.control( `${this.name}`, 'calendar-picker-rendered', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			let { pickerNode } = ctx.originalEvent.detail;

			if( !pickerNode || !this.tokens.length ) return;

			this.renderPresetsBar( pickerNode );

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-deactivate-editing', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( ctx.isStopped ) return;

			this.destroyBar();

		}, this, scopeNameClass );

	}

	renderPresetsBar( pickerNode ){

		let { bar } = this.nodes;

		if( bar ) bobber.abortController.abort( bar );

		bar = this.nodes.bar = controlCore.buildControlArea( 'relative-presets', 'div' );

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

		let { signal } = bobber.abortController.registerNode( bar );

		// Локальный слушатель прямо на bar — живёт ровно столько, сколько открыт поповер
		bar.addEventListener( 'click', e => {

			let btn = e.target.closest( 'button[data-token]' );
			if( !btn ) return;

			e.preventDefault();
			e.stopPropagation();

			let token = btn.dataset.token;
			if( !token || !dateUtils.isRelativeToken( token ) ) return;

			let displayStr = this.control.getDisplayValue( token );

			this.control.setValue( displayStr, true );
			this.control.deactivateEditing( { reason: 'selectRelativePreset', value: token } );

		}, { signal } );

		pickerNode.append( bar );

	}

	destroyBar(){

		bobber.abortController.abort( this.nodes.bar );

		this.nodes.bar = null;

	}

	disconnect(){

		this.destroyBar();

	}

}

bobber.modifiers.register( 'dateRelativePresets', DateRelativePresetsModifier );


console.log( '[ DateRelativePresetsModifier:: Инициализация модуля ]' );

export default DateRelativePresetsModifier;
