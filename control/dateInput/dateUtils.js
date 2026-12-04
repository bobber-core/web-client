
// import { dateUtils } from '/lib/bobber/control/dateInput/dateUtils.js';


"use strict";


const RELATIVE_PRESETS = { // Pеестр относительных дат и резолвер:

	today: {
		title: 'Сегодня',
		aliases: [ 'сегодня', 'today' ],
		formats: [ 'date', 'datetime' ],
		resolve( now, format ){
			return format === 'datetime'
				? new Date( now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0 )
				: new Date( now.getFullYear(), now.getMonth(), now.getDate() );
		}
	},

	endOfToday: {
		title: 'Конец дня',
		aliases: [ 'конец дня', 'конец сегодня', 'endOfToday' ],
		formats: [ 'datetime' ],
		resolve( now ){
			return new Date( now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999 );
		}
	},

	yesterday: {
		title: 'Вчера',
		aliases: [ 'вчера', 'yesterday' ],
		formats: [ 'date', 'datetime' ],
		resolve( now ){
			return new Date( now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0 );
		}
	},

	tomorrow: {
		title: 'Завтра',
		aliases: [ 'завтра', 'tomorrow' ],
		formats: [ 'date', 'datetime' ],
		resolve( now ){
			return new Date( now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0 );
		}
	},

	startOfWeek: {
		title: 'Начало недели',
		aliases: [ 'начало недели', 'startOfWeek' ],
		formats: [ 'date', 'datetime' ],
		resolve( now ){
			let day = ( now.getDay() + 6 ) % 7;
			return new Date( now.getFullYear(), now.getMonth(), now.getDate() - day, 0, 0, 0, 0 );
		}
	},

	endOfWeek: {
		title: 'Конец недели',
		aliases: [ 'конец недели', 'endOfWeek' ],
		formats: [ 'date', 'datetime' ],
		resolve( now, format ){
			let day = ( now.getDay() + 6 ) % 7;
			let endDay = now.getDate() + ( 6 - day );
			return format === 'datetime'
				? new Date( now.getFullYear(), now.getMonth(), endDay, 23, 59, 59, 999 )
				: new Date( now.getFullYear(), now.getMonth(), endDay );
		}
	},

	startOfMonth: {
		title: 'Начало месяца',
		aliases: [ 'начало месяца', 'этот месяц', 'startOfMonth' ],
		formats: [ 'date', 'datetime', 'month' ],
		resolve( now ){
			return new Date( now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0 );
		}
	},

	endOfMonth: {
		title: 'Конец месяца',
		aliases: [ 'конец месяца', 'endOfMonth' ],
		formats: [ 'date', 'datetime', 'month' ],
		resolve( now, format ){
			return format === 'datetime'
				? new Date( now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999 )
				: new Date( now.getFullYear(), now.getMonth() + 1, 0 );
		}
	},

	startOfLastMonth: {
		title: 'Начало прошлого месяца',
		aliases: [ 'начало прошлого месяца', 'прошлый месяц', 'startOfLastMonth' ],
		formats: [ 'date', 'datetime', 'month' ],
		resolve( now ){
			return new Date( now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0 );
		}
	},

	endOfLastMonth: {
		title: 'Конец прошлого месяца',
		aliases: [ 'конец прошлого месяца', 'endOfLastMonth' ],
		formats: [ 'date', 'datetime', 'month' ],
		resolve( now, format ){
			return format === 'datetime'
				? new Date( now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999 )
				: new Date( now.getFullYear(), now.getMonth(), 0 );
		}
	},

	startOfYear: {
		title: 'Начало года',
		aliases: [ 'начало года', 'этот год', 'startOfYear' ],
		formats: [ 'date', 'datetime', 'month', 'year' ],
		resolve( now ){
			return new Date( now.getFullYear(), 0, 1, 0, 0, 0, 0 );
		}
	},

	endOfYear: {
		title: 'Конец года',
		aliases: [ 'конец года', 'endOfYear' ],
		formats: [ 'date', 'datetime', 'month', 'year' ],
		resolve( now, format ){
			return format === 'datetime'
				? new Date( now.getFullYear(), 11, 31, 23, 59, 59, 999 )
				: new Date( now.getFullYear(), 11, 31 );
		}
	}

};


let dateUtils = {

	pad2( num ){

		return String( num ).padStart( 2, '0' );

	},

	pad4( num ){

		return String( num ).padStart( 4, '0' );

	},

	getLocalizedMonths( locale = navigator.language || 'ru-RU' ){

		let formatter = new Intl.DateTimeFormat( locale, { month: 'long' } );

		return Array.from( { length: 12 }, ( _, i ) => {

			let name = formatter.format( new Date( 2026, i, 15 ) );

			return name.charAt( 0 ).toUpperCase() + name.slice( 1 );

		});

	},

	getLocalizedWeekdays( locale = navigator.language || 'ru-RU' ){

		let formatter = new Intl.DateTimeFormat( locale, { weekday: 'short' } );

		return Array.from( { length: 7 }, ( _, i ) => {

			return formatter.format( new Date( 2026, 0, 5 + i ) ).toUpperCase();

		});

	},

	isValidCalendarDate( year, month, day, hours = 0, minutes = 0, seconds = 0 ){

		if( year < 1000 || year > 9999 ) return false;
		if( month < 1 || month > 12 ) return false;
		if( day < 1 || day > 31 ) return false;
		if( hours < 0 || hours > 23 ) return false;
		if( minutes < 0 || minutes > 59 ) return false;
		if( seconds < 0 || seconds > 59 ) return false;

		let date = new Date( year, month - 1, day );
		return date.getFullYear() === year &&
			   date.getMonth() === month - 1 &&
			   date.getDate() === day;

	},

	parseFlexibleDateParts( dateStr ){ // Парсер даты: понимает YYYY.MM.DD, YYYY-MM-DD, DD.MM.YYYY, DD-MM-YYYY
		
		let parts = dateStr.trim().split( /[.\-/]/ );

		if( parts.length !== 3 ) return null;

		let yearStr, monthStr, dayStr;

		// 1. Год в начале (YYYY.MM.DD или YYYY-MM-DD)
		if( /^\d{4}$/.test( parts[ 0 ] ) ){

			[ yearStr, monthStr, dayStr ] = parts;

		}
		
		// 2. Год в конце (DD.MM.YYYY или DD-MM-YYYY)
		else if( /^\d{4}$/.test( parts[ 2 ] ) ){

			[ dayStr, monthStr, yearStr ] = parts;

		// Двухзначный год или кривой формат запрещаем
		} else {

			return null;

		}

		if( !/^\d{1,2}$/.test( monthStr ) || !/^\d{1,2}$/.test( dayStr ) ) return null;

		let year  = Number( yearStr );
		let month = Number( monthStr );
		let day   = Number( dayStr );

		if( !this.isValidCalendarDate( year, month, day ) ) return null;

		return {
			year,
			month,
			day,
			iso: `${this.pad4( year )}-${this.pad2( month )}-${this.pad2( day )}`
		};

	},

	ensureUtcIsoString( str ){

		if( /(?:Z|[+-]\d{2}:?\d{2})$/i.test( str ) ) return str;

		if( /^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test( str ) ){

			return str.replace( ' ', 'T' ) + 'Z';

		}

		return str;

	},

	autocompleteDateStr( str ){

		let parts = str.trim().split( /[.\-/]/ );

		let now = new Date();

		let curMonth = this.pad2( now.getMonth() + 1 );

		let curYear  = this.pad4( now.getFullYear() );

		// 1. Введено только число дня: "22" -> "22.11.2026"
		if( parts.length === 1 && /^\d{1,2}$/.test( parts[ 0 ] ) ){

			return `${parts[ 0 ]}.${curMonth}.${curYear}`;

		}

		// 2. Введены день и месяц: "22.11" -> "22.11.2026"
		if( parts.length === 2 && !/^\d{4}$/.test( parts[ 0 ] ) ){

			if( /^\d{1,2}$/.test( parts[ 0 ] ) && /^\d{1,2}$/.test( parts[ 1 ] ) ){

				return `${parts[ 0 ]}.${parts[ 1 ]}.${curYear}`;

			}

		}

		return str;
	},

	autocompleteTimeStr( str ){

		let parts = str.trim().split( /[:.\-]/ );

		if( parts.length === 1 && /^\d{1,2}$/.test( parts[ 0 ] ) ){

			return `${parts[ 0 ]}:00:00`;

		}

		if( parts.length === 2 && /^\d{1,2}$/.test( parts[ 0 ] ) && /^\d{1,2}$/.test( parts[ 1 ] ) ){

			return `${parts[ 0 ]}:${parts[ 1 ]}:00`;

		}

		return str;

	},

	toStorageIso( date, format = 'date' ){ // Единая точка сборки ISO для хранения ( убираем дублирование из commitDate и FORMAT_CONFIG )

		let year  = this.pad4( date.getFullYear() );
		let month = this.pad2( date.getMonth() + 1 );
		let day   = this.pad2( date.getDate() );

		if( format === 'year' )     return `${year}-01-01`;
		if( format === 'month' )    return `${year}-${month}-01`;
		if( format === 'date' )     return `${year}-${month}-${day}`;
		if( format === 'datetime' ) return date.toISOString();

		if( format === 'time' ){

			let ref = new Date( 2000, 0, 1, date.getHours(), date.getMinutes(), date.getSeconds(), 0 );

			return `0001-01-01T${ref.toISOString().split( 'T' )[ 1 ]}`;

		}

		return `${year}-${month}-${day}`;

	},

	////////////////////////////////////////////////////////////
	// Работа с относительными датами

	RELATIVE_PRESETS,

	isRelativeToken( value ){

		return typeof value === 'string' && Object.hasOwn( RELATIVE_PRESETS, value.trim() );

	},

	getRelativePreset( token ){

		if( typeof token !== 'string' ) return null;
		return RELATIVE_PRESETS[ token.trim() ] ?? null;

	},

	parseRelativeToken( inputStr, allowedTokens = null ){

		let clean = String( inputStr ?? '' ).trim().toLowerCase();
		if( !clean ) return null;

		let entries = Object.entries( RELATIVE_PRESETS );

		if( Array.isArray( allowedTokens ) ){

			entries = entries.filter( ( [ key ] ) => allowedTokens.includes( key ) );

		}

		for( let [ key, preset ] of entries ){

			if( key.toLowerCase() === clean ) return key;
			if( preset.title.toLowerCase() === clean ) return key;
			if( preset.aliases?.some( a => a.toLowerCase() === clean ) ) return key;

		}

		return null;

	},

	resolveRelativeDate( token, format = 'date', baseDate = new Date() ){

		let preset = this.getRelativePreset( token );
		if( !preset ) return null;

		return preset.resolve( baseDate, format );

	},

	resolveRelativeIso( token, format = 'date', baseDate = new Date() ){

		let dt = this.resolveRelativeDate( token, format, baseDate );
		if( !dt ) return null;

		return this.toStorageIso( dt, format );

	}


};




dateUtils.LOCALIZED_MONTHS = dateUtils.getLocalizedMonths();
dateUtils.LOCALIZED_WEEKDAYS = dateUtils.getLocalizedWeekdays();

//console.log( '[ dateUtils:: Инициализация модуля ]' );

export { dateUtils };
