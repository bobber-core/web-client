
// import { DateInput } from '/lib/bobber/control/dateInput/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { Input } from '/lib/bobber/control/input/index.js';

import { dateUtils } from '/lib/bobber/control/dateInput/dateUtils.js';


"use strict";


let { pad2, pad4, LOCALIZED_MONTHS } = dateUtils;

const FORMAT_CONFIG = {

	year: {		// Вывод: 2026г. | Ввод: 2026 или 2026г. | Хранение: '2026-01-01'

		placeholder: 'ГГГГ',

		displaySuffix: 'г.',

		maxLength: 6,

		filterInput( val ){

			return val.replace( /[^\dг.]/gi, '' );

		},

		format( rawValue, prop ){

			let match = String( rawValue ).trim().match( /^(\d{4})/ );

			if( !match ) return String( rawValue );

			let suffix = prop?.displaySuffix ?? this.displaySuffix;

			return `${match[1]}${suffix}`;

		},

		parse( inputStr ){

			let str = inputStr.trim();

			// 1. Уже готовый формат хранения YYYY-01-01 (или любая YYYY-MM-DD)
			let isoMatch = str.match( /^(\d{4})-\d{2}-\d{2}$/ );

			if( isoMatch ){

				let y = Number( isoMatch[ 1 ] ); // <-- берём первую группу захвата!

				if( y >= 1000 && y <= 9999 ){

					let localDate = new Date( y, 0, 1 );

					return dateUtils.toStorageIso( localDate, 'year' );

				}

			}


			// 2. Ввод пользователя: 2026 или 2026г.
			let clean = str.replace( /\s*г\.?$/i, '' ).trim();

			if( /^\d{4}$/.test( clean ) ){

				let year = Number( clean );

				if( year >= 1000 && year <= 9999 ){

					let localDate = new Date( year, 0, 1 );

					return dateUtils.toStorageIso( localDate, 'year' );

				}

			}

			return null;

		}

	},

	month: {	// Вывод: Ноябрь 2026г. | Ввод: 2026.11, 11.2026, Ноябрь 2026 | Хранение: '2026-11-01'

		placeholder: 'ГГГГ.ММ',

		displayPattern: 'MMMM YYYYг.',

		maxLength: 25,

		filterInput( val ){

			return val;

		},

		format( rawValue, prop ){

			let str = String( rawValue ).trim();
			let match = str.match( /^(\d{4})[-.](\d{2})/ );
			if( !match ) return str;

			let year = Number( match[1] );
			let month = Number( match[2] );
			if( month < 1 || month > 12 ) return str;

			let pattern = prop?.displayPattern ?? this.displayPattern;
			let monthName = LOCALIZED_MONTHS[ month - 1 ];

			return pattern
				.replace( 'MMMM', monthName )
				.replace( 'MM', pad2( month ) )
				.replace( 'YYYY', pad4( year ) );

		},

		parse( inputStr ){

			let str = inputStr.trim();

			// Автодополнение: если ввели только месяц ("11" или "3") -> "2026.11"
			if( /^\d{1,2}$/.test( str ) ){

				str = `${pad4( new Date().getFullYear() )}.${str}`;

			}

			// 1. Уже готовый ISO YYYY-MM-01 (или YYYY-MM)
			let isoMatch = str.match( /^(\d{4})-(\d{2})(?:-\d{2})?$/ );

			if( isoMatch ){

				let y = Number( isoMatch[1] ), m = Number( isoMatch[2] );

				if( y >= 1000 && y <= 9999 && m >= 1 && m <= 12 ){

					let localDate = new Date( y, m - 1, 1 );

					return dateUtils.toStorageIso( localDate , 'month' );

				}

			}

			// 2. Цифровой ввод: YYYY.MM, YYYY-MM или MM.YYYY, MM-YYYY
			let numParts = str.split( /[.\-/]/ );

			if( numParts.length === 2 ){

				let yearStr, monthStr;

				if( /^\d{4}$/.test( numParts[0] ) ){

					[ yearStr, monthStr ] = numParts;

				} else

				if( /^\d{4}$/.test( numParts[1] ) ){

					[ monthStr, yearStr ] = numParts;

				}

				if( yearStr && /^\d{1,2}$/.test( monthStr ) ){

					let y = Number( yearStr ), m = Number( monthStr );

					if( y >= 1000 && y <= 9999 && m >= 1 && m <= 12 ){

						let localDate = new Date( y, m - 1, 1 );

						return dateUtils.toStorageIso( localDate , 'month' );

					}

				}

			}

			// 3. Текстовый ввод: "Ноябрь 2026г.", "май" или "нояб"
			let lowerStr = str.toLowerCase();
			let cleanWord = lowerStr.replace( /[^а-яa-zё]/gi, '' );

			let monthIdx = LOCALIZED_MONTHS.findIndex( mName => {

				let lowerMonth = mName.toLowerCase();

				return lowerStr.includes( lowerMonth ) || ( cleanWord.length >= 3 && lowerMonth.startsWith( cleanWord ) );

			});

			if( monthIdx !== -1 ){

				let yearMatch = str.match( /(\d{4})/ );

				let year = yearMatch ? Number( yearMatch[ 1 ] ) : new Date().getFullYear();

				if( year >= 1000 && year <= 9999 ){

					let localDate = new Date( year, monthIdx, 1 );

					return dateUtils.toStorageIso( localDate , 'month' );

				}

			}

			return null;

		}

	},

	date: {		// Вывод: 2026.11.22 | Ввод: 2026.11.22, 22-11-2026 и т.д. | Хранение: '2026-11-22'

		placeholder: 'ГГГГ.ММ.ДД',

		maxLength: 10,

		filterInput( val ){

			return val.replace( /[^\d.\-/]/g, '' );

		},

		format( rawValue ){

			let str = String( rawValue ).trim();

			let parsed = dateUtils.parseFlexibleDateParts( str );

			if( !parsed ) return str;

			return `${pad4( parsed.year )}.${pad2( parsed.month )}.${pad2( parsed.day )}`;

		},

		parse( inputStr ){

			let str = dateUtils.autocompleteDateStr( inputStr );

			let parsed = dateUtils.parseFlexibleDateParts( str );

			return parsed ? parsed.iso : null;

		}

	},

	datetime: {	// Вывод: 2026.11.22 17:30:52 | Ввод: гибкая дата + время | Хранение: UTC ISO '...Z'

		placeholder: 'ГГГГ.ММ.ДД ЧЧ:ММ:СС',

		maxLength: 19,

		filterInput( val ){

			return val.replace( /[^\d.\-/:\s]/g, '' );

		},

		format( rawValue ){

			let str = String( rawValue ).trim();

			// Если это локальный ввод в процессе редактирования (например "2026.11.22 17:30:52")
			let localEditMatch = str.match( /^([\d.\-/]+)\s+(\d{1,2})[:.\-](\d{1,2})(?:[:.\-](\d{1,2}))?$/ );

			if( localEditMatch && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test( str ) ){

				let parsedDate = dateUtils.parseFlexibleDateParts( localEditMatch[ 1 ] );

				if( parsedDate ){

					let h = pad2( localEditMatch[ 2 ] );
					let m = pad2( localEditMatch[ 3 ] );
					let s = pad2( localEditMatch[ 4 ] ?? 0 );

					return `${pad4( parsedDate.year )}.${pad2( parsedDate.month )}.${pad2( parsedDate.day )} ${h}:${m}:${s}`;

				}

			}

			// Иначе парсим как UTC ISO из стейта/БД и переводим в локальное время
			let utcStr = dateUtils.ensureUtcIsoString( str );
			let date = new Date( utcStr );
			if( isNaN( date.getTime() ) ) return str;

			let y   = pad4( date.getFullYear() );
			let m   = pad2( date.getMonth() + 1 );
			let d   = pad2( date.getDate() );
			let h   = pad2( date.getHours() );
			let min = pad2( date.getMinutes() );
			let sec = pad2( date.getSeconds() );

			return `${y}.${m}.${d} ${h}:${min}:${sec}`;

		},

		parse( inputStr ){

			let str = inputStr.trim();

			if( /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test( str ) ) return str;

			let parts = str.split( /\s+/ );
			if( parts.length > 2 ) return null;

			let datePart = dateUtils.autocompleteDateStr( parts[ 0 ] );
			let timePart = parts[ 1 ] ? dateUtils.autocompleteTimeStr( parts[ 1 ] ) : '00:00:00';

			let parsedDate = dateUtils.parseFlexibleDateParts( datePart );
			if( !parsedDate ) return null;

			let timeMatch = timePart.match( /^(\d{1,2})[:.\-](\d{1,2})(?:[:.\-](\d{1,2}))?$/ );
			if( !timeMatch ) return null;

			let hours   = Number( timeMatch[ 1 ] );
			let minutes = Number( timeMatch[ 2 ] );
			let seconds = Number( timeMatch[ 3 ] ?? 0 );

			if( !dateUtils.isValidCalendarDate( parsedDate.year, parsedDate.month, parsedDate.day, hours, minutes, seconds ) ){

				return null;

			}

			let localDate = new Date( parsedDate.year, parsedDate.month - 1, parsedDate.day, hours, minutes, seconds, 0 );

			return dateUtils.toStorageIso( localDate, 'datetime' );


		}

	},

	time: {		// Вывод: 17:30:52 | Ввод: 17:30, 17-30-52, 17.30.52 | Хранение: '0001-01-01THH:mm:ss.000Z'

		placeholder: 'ЧЧ:ММ:СС',

		maxLength: 8,

		filterInput( val ){

			return val.replace( /[^\d:.\-]/g, '' );

		},

		format( rawValue ){

			let str = String( rawValue ).trim();

			// 1. Локальный ввод в процессе редактирования ("17:30", "17-30-52")
			let localMatch = str.match( /^(\d{1,2})[:.\-](\d{1,2})(?:[:.\-](\d{1,2}))?$/ );

			if( localMatch ){

				let h = pad2( localMatch[ 1 ] );
				let m = pad2( localMatch[ 2 ] );
				let s = pad2( localMatch[ 3 ] ?? 0 );

				return `${h}:${m}:${s}`;

			}

			// 2. Извлекаем время из ISO ('0001-01-01T14:30:52.000Z')
			let timePartMatch = str.match( /T(\d{2}:\d{2}:\d{2}(?:\.\d+)?)(Z|[+-]\d{2}:?\d{2})?$/i );

			if( timePartMatch ){

				let tz = timePartMatch[ 2 ] ?? 'Z';

				let modernRefDate = new Date( `2000-01-01T${timePartMatch[ 1 ]}${tz}` );

				if( !isNaN( modernRefDate.getTime() ) ){

					let h   = pad2( modernRefDate.getHours() );
					let min = pad2( modernRefDate.getMinutes() );
					let sec = pad2( modernRefDate.getSeconds() );

					return `${h}:${min}:${sec}`;

				}

			}

			return str;

		},

		parse( inputStr ){

			let str = inputStr.trim();

			if( /^0001-01-01T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test( str ) ) return str;

			str = dateUtils.autocompleteTimeStr( str );

			let match = str.match( /^(\d{1,2})[:.\-](\d{1,2})(?:[:.\-](\d{1,2}))?$/ );
			if( !match ) return null;

			let hours   = Number( match[ 1 ] );
			let minutes = Number( match[ 2 ] );
			let seconds = Number( match[ 3 ] ?? 0 );

			if( !dateUtils.isValidCalendarDate( 2000, 1, 1, hours, minutes, seconds ) ){

				return null;

			}

			let localDate = new Date( 2000, 0, 1, hours, minutes, seconds, 0 );

			return dateUtils.toStorageIso( localDate, 'time' );

		}

	}

};



let scopeNameClass = 'DateInput';

class DateInput extends Input {

	constructor( prop, opts, parent ){

		super( prop, opts, parent );

		prop[ 'format' ] ??= prop.content ?? 'date';
		prop[ 'placeholder' ] ??= this.formatConfig.placeholder;

	}

	attachAutoModifiers(){

		super.attachAutoModifiers();

		let { prop } = this;

		if( prop.buttons?.calendar === false ) return;

		prop.modifiers ??= [];

		let hasPicker = prop.modifiers.some( m => m.name === 'dateCalendarPicker' );

		if( !hasPicker ){

			prop.modifiers.push({

				name: 'dateCalendarPicker',
				path: '/lib/bobber/control/dateInput/',
				showUponActivation: prop.showUponActivation ?? true,
				pickerContainer: prop.pickerContainer ?? 'droplist',
				pickerPlacement: prop.pickerPlacement ?? 'bottom-center'

			});

		}

		if( prop.presets ){

			let hasRelative = prop.modifiers.some( m => m.name === 'dateRelativePresets' );

			if( !hasRelative ){

				prop.modifiers.push({
					name: 'dateRelativePresets',
					path: '/lib/bobber/control/dateInput/',
					presets: prop.presets
				});

			}

		}

	}


	buildContainerNodes(){

		let container = super.buildContainerNodes();

		let { buttons } = this.prop;

		if( buttons?.calendar !== false ){

			let calendarBtn = controlCore.buildControlButton( { icon: 'bi-calendar3', role: 'calendar' }, this );

			this.nodes.fieldGroup.append( calendarBtn );

		}

		return container;

	}

	buildInputNode( e ){

		let input = super.buildInputNode( e );

		input.type = 'text';
		input.maxLength = this.formatConfig.maxLength;

		input.addEventListener( 'input', ( ev ) => this.#handleInputFilter( ev ) );

		return input;

	}


	getDisplayValue( value ){

		if( core.isEmpty( value ) ) return '';

		if( dateUtils.isRelativeToken( value ) ){

			return dateUtils.getRelativePreset( value ).title;

		}

		return this.formatConfig.format( value, this.prop );

	}

	normalizeValue( value ){

		if( core.isEmpty( value ) ) return '';

		let str = String( value ).trim();

		// 1. Проверяем относительный токен или его текстовый алиас ("Сегодня", "Начало месяца")
		let token = dateUtils.parseRelativeToken( str, this.relativePresetTokens );

		if( token ) return token;

		// 2. Штатный парсинг даты/времени
		let parsed = this.formatConfig.parse( str );

		return parsed !== null ? parsed : this.dataValue;

	}

	#handleInputFilter( e )
	{

		if( core.isFilled( this.relativePresetTokens ) ) return;

		let input = e.target;

		let filtered = this.formatConfig.filterInput( input.value );

		if( input.value !== filtered ){

			input.value = filtered;

			this.setValue( filtered, false );

		}

	}

	get formatConfig(){
		
		return FORMAT_CONFIG[ this.prop.format ] ?? FORMAT_CONFIG.date;
	
	}


	validate( value = this.value ){

		let rawStr = String( value ?? '' ).trim();

		if( rawStr === '' ) return true;

		if( dateUtils.parseRelativeToken( rawStr, this.relativePresetTokens ) ) return true;

		return this.formatConfig.parse( rawStr ) !== null;

	}

	getResolvedValue( baseDate = new Date() ){

		let raw = this.dataValue;

		if( core.isEmpty( raw ) ) return '';

		if( dateUtils.isRelativeToken( raw ) ){

			return dateUtils.resolveRelativeIso( raw, this.prop.format ?? 'date', baseDate ) ?? '';

		}

		return raw;

	}

	get resolvedValue(){

		return this.getResolvedValue();

	}

}

bobber.controls.register( 'bobber.dateInput', DateInput );

//bobber.controls.register( 'dateinput', DateInput );


console.log( '[ DateInput:: Инициализация модуля ]' );

export { DateInput, dateUtils };

/* Описание, Примеры, Examples

	=============================================================================
	ОБЩАЯ СПЕЦИФИКАЦИЯ КОНТРОЛА ( bobber.dateInput )
	=============================================================================
	Контрол наследуется от bobber.input и поддерживает все его базовые свойства
	( layout, showLegend, readOnly, buttons: { clear: true }, multiple и т.д. ).

	Автоматически подключает модификаторы:
	- dateCalendarPicker ( если buttons.calendar !== false )
		В контрол автоматически добавляется кнопка открытия календаря: buttons.calendar ( default: true )
	- dateRelativePresets ( если передано свойство presets: true | string[] )

	ОТНОСИТЕЛЬНЫЕ ДАТЫ / ПРЕСЕТЫ ( свойство presets ):
	- Позволяет выбирать и хранить в стейте динамические токены:
	  'today', 'yesterday', 'tomorrow', 'startOfToday', 'endOfToday',
	  'startOfWeek', 'endOfWeek', 'startOfMonth', 'endOfMonth',
	  'startOfLastMonth', 'endOfLastMonth', 'startOfYear', 'endOfYear'.
	- В режиме просмотра отображается заголовок пресета ( «Завтра», «Начало месяца» ),
	  при ручном вводе понимает текстовые названия и синонимы.
	- Актуальная ISO-дата на текущий момент вычисляется через control.getResolvedValue()
	  или геттер control.resolvedValue ( для обычной даты возвращает её как есть ).

	ФОРМАТЫ ДАННЫХ ( свойство format ):
	-----------------------------------------------------------------------------
	format		| Отображение в поле	| Хранение в стейте ( ISO )
	-----------------------------------------------------------------------------
	'date'		| 2026.11.22			| '2026-11-22'
	'datetime'	| 2026.11.22 17:30:52	| '2026-11-22T14:30:52.000Z' ( UTC )
	'month'		| Ноябрь 2026г.			| '2026-11-01'
	'year'		| 2026г.				| '2026-01-01'
	'time'		| 17:30:52				| '0001-01-01T14:30:52.000Z' ( UTC )
	-----------------------------------------------------------------------------

	УМНЫЙ РУЧНОЙ ВВОД И АВТОДОПОЛНЕНИЕ:
	- Для 'date' и 'datetime': понимает разделители ( . - / ), прямой и обратный порядок ( ДД.ММ.ГГГГ и ГГГГ.ММ.ДД ).
	  Если ввести только день ("22") или день и месяц ("22.11"), автоматически подставит текущие месяц и год.
	- Для 'month': понимает "2026.11", "11.2026", "11" (подставит текущий год), а также текст ("Ноябрь 2026", "нояб").
	- Для 'year': понимает "2026" и "2026г.".
	- Для 'time': понимает "17", "17:30", "17-30-52", "17.30.52".


	=============================================================================
	ВАРИАНТ 1: Базовые режимы ( формат вывода и хранения в стейте )
	Календарь по умолчанию открывается в выпадающем списке ( pickerContainer: 'droplist' )
	=============================================================================

	////////////////////////////////////////////////////////////////////////////////////////////////
	// 1.1. Обычная дата ( ДД.ММ.ГГГГ -> 'YYYY-MM-DD' )
	simpleDate: {
		name: "simpleDate",
		type: "bobber.dateInput",				-> Тип контрола в фабрике bobber.controls
		title: "Дата события",					-> Заголовок, выводится в легенду
		format: "date",							-> Режим работы: date, datetime, month, year, time. default - 'date'
		layout: "stacked",						-> Варианты: inline, stacked, adaptive. default - 'stacked'
		buttons: { clear: true },				-> Выводить кнопку очистки ( крестик ). Кнопка календаря включена по умолчанию
		showLegend: true,						-> Выводить или нет легенду. default - Boolean( prop?.title )
		readOnly: false,						-> Только просмотр, запрет редактирования и открытия календаря
		pathData: "data.simpleDate",			-> Путь к данным в стейте. В стейт запишется строка '2026-11-22'
		placeholder: "ГГГГ.ММ.ДД",				-> Подсказка ввода. default - подставляется автоматически под выбранный format
		showUponActivation: true				-> Открывать ли календарь сразу при фокусе/клике на поле. default - true
	},

	////////////////////////////////////////////////////////////////////////////////////////////////
	// 1.2. Дата и время ( ДД.ММ.ГГГГ ЧЧ:ММ:СС -> UTC ISO '...Z' )
	// Внимание: ввод и отображение идут в ЛОКАЛЬНОМ времени пользователя,
	// но в стейт/БД контрол автоматически конвертирует и сохраняет в UTC!
	eventDateTime: {
		name: "eventDateTime",
		type: "bobber.dateInput",
		title: "Дата и время начала",
		format: "datetime",						-> Включает выбор дня в календаре + вкладки выбора Часов / Минут / Секунд
		buttons: { clear: true },
		pathData: "data.eventDateTime"			-> В стейт запишется '2026-11-22T14:30:52.000Z'
	},

	////////////////////////////////////////////////////////////////////////////////////////////////
	// 1.3. Только месяц и год ( Ноябрь 2026г. -> 'YYYY-MM-01' )
	reportMonth: {
		name: "reportMonth",
		type: "bobber.dateInput",
		title: "Отчётный период (месяц)",
		format: "month",						-> Календарь открывается сразу на выборе месяца (без сетки дней)
		displayPattern: "MMMM YYYYг.",			-> Паттерн форматирования вывода ( доступно: MMMM, MM, YYYY ). default - 'MMMM YYYYг.'
		buttons: { clear: true },
		pathData: "data.reportMonth"			-> В стейт запишется первый день месяца: '2026-11-01'
	},

	////////////////////////////////////////////////////////////////////////////////////////////////
	// 1.4. Только год ( 2026г. -> 'YYYY-01-01' )
	birthYear: {
		name: "birthYear",
		type: "bobber.dateInput",
		title: "Год выпуска",
		format: "year",							-> Календарь открывается сразу на десятилетии (выбор года)
		displaySuffix: "г.",					-> Суффикс при отображении года. default - 'г.'
		buttons: { clear: true },
		pathData: "data.birthYear"				-> В стейт запишется '2026-01-01'
	},

	////////////////////////////////////////////////////////////////////////////////////////////////
	// 1.5. Только время ( ЧЧ:ММ:СС -> '0001-01-01THH:mm:ss.000Z' )
	// Отображается в локальном времени, в стейте хранится как UTC время с базовой датой 0001-01-01
	alarmTime: {
		name: "alarmTime",
		type: "bobber.dateInput",
		title: "Время уведомления",
		format: "time",							-> В пикере открывается только интерфейс выбора Часов, Минут и Секунд
		buttons: { clear: true },
		pathData: "data.alarmTime"				-> В стейт запишется '0001-01-01T14:30:52.000Z'
	},


	=============================================================================
	ВАРИАНТ 2: Настройка контейнера календаря ( Droplist vs Tooltip )
	По умолчанию ширина пикера равна ширине контрола ( droplist ).
	Если контрол слишком узкий или слишком широкий, пикер можно вывести в Tooltip.
	=============================================================================

	// Вывод календаря в всплывающем тултипе ( фиксированная ширина по контенту )
	tooltipDate: {
		name: "tooltipDate",
		type: "bobber.dateInput",
		title: "Дата в тултипе",
		format: "date",
		buttons: { clear: true },
		pathData: "data.tooltipDate",

		pickerContainer: "tooltip",				-> Где рендерить календарь: 'droplist' ( выпадающий список ) | 'tooltip' ( тултип ). default - 'droplist'
		pickerPlacement: "bottom-center",		-> Позиционирование тултипа ( side-align: top/bottom/left/right/middle - start/center/end ). default - 'bottom-center'
		showUponActivation: true				-> Открывать ли календарь сразу при фокусе/клике на поле. default - true
	},


	=============================================================================
	ВАРИАНТ 3: Управление кнопками и режимом только ручного ввода
	=============================================================================

	// Отключение иконки календаря или отмена автооткрытия при клике в поле
	manualDateInput: {
		name: "manualDateInput",
		type: "bobber.dateInput",
		title: "Дата (календарь только по кнопке)",
		format: "date",
		showUponActivation: false,				-> При клике в поле пикер НЕ откроется (удобно для быстрого ручного ввода), но откроется по клику на иконку календаря
		buttons: {
			clear: true,
			calendar: true						-> Явное управление кнопкой календаря. Если передать false — пикер отключится полностью
		},
		pathData: "data.manualDateInput"
	},


	=============================================================================
	ВАРИАНТ 4: Множественный выбор дат ( multiple: true )
	Подключается базовый модификатор inputMultipleValues. В стейт пишется массив ISO-строк.
	Работает с любым format ( date, month, year и т.д. ) и любым pickerContainer.
	=============================================================================

	// Список уникальных дат в виде чипсов
	multiDates: {
		name: "multiDates",
		type: "bobber.dateInput",
		title: "Даты проведения",
		format: "date",
		pickerContainer: "tooltip",				-> Отлично сочетается с multiple, чтобы тултип не растягивался на всю ширину списка чипсов
		buttons: { clear: true },
		pathData: "data.multiDates",			-> В стейт запишется массив: [ '2026-01-01', '2026-05-09' ]

		multiple: true,							-> Включает множественный ввод ( массив значений в стейте ). default - false
		uniqueValue: true,						-> Запретить выбор одинаковых дат в списке. default - true
		layoutMultiple: "chips"					-> Внешний вид выбранных значений: 'chips' | 'stacked'. default - 'chips'
	},


	=============================================================================
	ВАРИАНТ 5: Полный конфиг через массив modifiers ( расширенная настройка )
	Используется, если нужно явно переопределить параметры модификатора dateCalendarPicker
	=============================================================================

	customCalendarDate: {
		name: "customCalendarDate",
		type: "bobber.dateInput",
		title: "Кастомный пикер",
		format: "datetime",
		pathData: "data.customCalendarDate",
		modifiers: [
			{
				name: "dateCalendarPicker",
				path: "/lib/bobber/control/dateInput/",
				showUponActivation: true,		-> Открывать пикер при активации поля. default - true
				pickerContainer: "tooltip",		-> Контейнер вывода: 'droplist' | 'tooltip'. default - 'droplist'
				pickerPlacement: "right-start"	-> Выравнивание тултипа относительно поля. default - 'bottom-center'
			}
		]
	}


	=============================================================================
	ВАРИАНТ 6: Относительные даты / пресеты ( presets )
	Подключается модификатор dateRelativePresets. В стейт пишется строковый токен,
	а вычисленная ISO-дата получается через control.resolvedValue / control.getResolvedValue().
	=============================================================================

	// Полный набор пресетов под выбранный format
	relativeDate: {
		name: "relativeDate",
		type: "bobber.dateInput",
		title: "Дата дедлайна",
		format: "date",
		presets: true,							-> Включает чипсы пресетов в пикере и ввод словами ( 'today', 'tomorrow', 'startOfMonth' и др. ). default - false
		pickerContainer: "tooltip",
		buttons: { clear: true },
		pathData: "data.relativeDate"			-> В стейт запишется токен, например 'tomorrow' или 'endOfMonth'
	},

	// Ограниченный список пресетов ( передаётся массивом ключей )
	customPresetsDate: {
		name: "customPresetsDate",
		type: "bobber.dateInput",
		title: "Дата отчёта",
		format: "date",
		presets: [ "today", "startOfMonth", "endOfMonth", "startOfYear" ],
		pathData: "data.customPresetsDate"
	}


*/

