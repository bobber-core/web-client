
// import { dateUtils } from '/lib/bobber/control/dateInput/dateUtils.js';


"use strict";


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

	}

};

dateUtils.LOCALIZED_MONTHS = dateUtils.getLocalizedMonths();
dateUtils.LOCALIZED_WEEKDAYS = dateUtils.getLocalizedWeekdays();

//console.log( '[ dateUtils:: Инициализация модуля ]' );

export { dateUtils };
