// import { DateRange } from '/lib/bobber/control/dateRange/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { CompositeControl } from '/lib/bobber/control/atoms/compositeControl/index.js';

import { dateUtils } from '/lib/bobber/control/dateInput/dateUtils.js';


"use strict";


const DEFAULT_RANGE_PRESETS = [
	{ key: 'today',     title: 'Сегодня',       from: 'today',            to: 'today',          formats: [ 'date' ] },
	{ key: 'todayTime', title: 'Сегодня',		from: 'startOfToday',	  to: 'endOfToday',		formats: [ 'datetime' ] },
	{ key: 'yesterday', title: 'Вчера',         from: 'yesterday',        to: 'yesterday',      formats: [ 'date' ] },
	{ key: 'thisWeek',  title: 'Эта неделя',    from: 'startOfWeek',      to: 'endOfWeek',      formats: [ 'date', 'datetime' ] },
	{ key: 'thisMonth', title: 'Этот месяц',    from: 'startOfMonth',     to: 'endOfMonth',     formats: [ 'date', 'datetime', 'month' ] },
	{ key: 'thisYear',  title: 'Этот год',      from: 'startOfYear',      to: 'endOfYear',      formats: [ 'date', 'datetime', 'month', 'year' ] }
];

const DEFAULT_BOUND_PRESETS = {
	date: {
		from: [ 'startOfToday', 'startOfWeek', 'startOfMonth', 'startOfYear' ],
		to:   [ 'endOfToday', 'endOfWeek', 'endOfMonth', 'endOfYear' ]
	},
	datetime: {
		from: [ 'startOfToday', 'startOfWeek', 'startOfMonth', 'startOfYear' ],
		to:   [ 'endOfToday', 'endOfWeek', 'endOfMonth', 'endOfYear' ]
	},
	month: {
		from: [ 'startOfMonth', 'startOfYear' ],
		to:   [ 'endOfMonth', 'endOfYear' ]
	},
	year: {
		from: [ 'startOfYear' ],
		to:   [ 'endOfYear' ]
	}
};



let scopeNameClass = 'DateRange';

class DateRange extends CompositeControl {

	constructor( prop, opts, parent ){

		prop.placeholder ??= 'Не указан';
		prop.buttons ??= { clear: true };
		prop.format ??= prop.content ?? 'date';
		prop.allowOpenBounds ??= true;
		prop.rangeSeparator ??= '-';
		prop.presets ??= true;
		prop.childrenLayout ??= 'adaptive';

		super( prop, opts, parent );

	}

	getRangePresets(){

		let format = this.prop.format ?? 'date';

		if( Array.isArray( this.prop.rangePresets ) ){

			return this.prop.rangePresets;

		}

		if( this.prop.presets === false ) return [];

		return DEFAULT_RANGE_PRESETS.filter( p => !p.formats || p.formats.includes( format ) );

	}

	getChildrenConfig(){

		let { prop } = this;

		let basePath = prop.pathData !== undefined ? prop.pathData : prop.name;
		let pathFrom = prop.pathFrom ?? ( basePath ? `${basePath}.from` : 'from' );
		let pathTo   = prop.pathTo   ?? ( basePath ? `${basePath}.to`   : 'to' );

		let pickerContainer = prop.pickerContainer ?? 'tooltip';
		let pickerPlacement = prop.pickerPlacement ?? 'bottom-center';

		let format = prop.format ?? 'date';
		let boundDefaults = DEFAULT_BOUND_PRESETS[ format ] ?? {};

		let presetsFrom = prop.presetsFrom ?? ( prop.presets === true ? boundDefaults.from : prop.presets );
		let presetsTo   = prop.presetsTo   ?? ( prop.presets === true ? boundDefaults.to   : prop.presets );


		let items = {

			from: {
				name: 'from',
				type: 'bobber.dateInput',
				format: prop.format,
				showLegend: false,
				placeholder: prop.placeholderFrom ?? 'От',
				buttons: prop.buttonsFrom ?? { clear: false, calendar: prop.buttons?.calendar ?? true },
				pathData: pathFrom,
				pickerContainer,
				pickerPlacement,
				...( presetsFrom !== undefined && { presets: presetsFrom } ),
				...( prop.showUponActivation !== undefined && { showUponActivation: prop.showUponActivation } ),
				...( prop.displayPattern && { displayPattern: prop.displayPattern } ),
				...( prop.displaySuffix  && { displaySuffix: prop.displaySuffix } )
			},

			to: {
				name: 'to',
				type: 'bobber.dateInput',
				format: prop.format,
				showLegend: false,
				placeholder: prop.placeholderTo ?? 'До',
				buttons: prop.buttonsTo ?? { clear: false, calendar: prop.buttons?.calendar ?? true },
				pathData: pathTo,
				pickerContainer,
				pickerPlacement,
				...( presetsTo !== undefined && { presets: presetsTo } ),
				...( prop.showUponActivation !== undefined && { showUponActivation: prop.showUponActivation } ),
				...( prop.displayPattern && { displayPattern: prop.displayPattern } ),
				...( prop.displaySuffix  && { displaySuffix: prop.displaySuffix } )
			}

		};

		let imap = [ 'from', 'to' ];

		return { items, imap };

	}

	async withHeadlessChildren( callback ){

		return await super.withHeadlessChildren( async children => {

			let fromChild = children.find( c => c.prop?.name === 'from' );
			let toChild   = children.find( c => c.prop?.name === 'to' );

			this.#syncRangeTokensToChildren( fromChild, toChild );

			return await callback( children );

		});

	}

	subscribeEventHandlers(){

		super.subscribeEventHandlers();

		let handlers = this.eventHandlers;

		handlers.control( `${this.prop.name}`, 'calendar-picker-rendered', ( el, ctx ) => {

			let childControl = ctx.originalEvent?.detail?.control;

			if( !childControl || childControl === this ) return;
			if( !childControl.closestControl?.( this ) ) return;

			let { pickerNode } = ctx.originalEvent.detail;
			let presets = this.getRangePresets();

			if( !pickerNode || !presets.length ) return;

			childControl.modifiers?.dateCalendarPicker?.addAction( 'selectRangePreset', btn => {

				this.selectRangePreset( btn, presets );

			});

			this.renderRangePresetsBar( pickerNode, presets );

		}, this, scopeNameClass );


	}

	renderRangePresetsBar( pickerNode, presets ){

		let bar = controlCore.buildControlArea( 'range-presets', 'div' );

		let fromChild = this.getChild( 'from' );
		let toChild   = this.getChild( 'to' );

		let curFrom = fromChild ? fromChild.normalizeValue( fromChild.value ) : '';
		let curTo   = toChild   ? toChild.normalizeValue( toChild.value )     : '';

		for( let preset of presets ){

			let btn = document.createElement( 'button' );
			btn.type = 'button';
			btn.name = 'selectRangePreset';
			btn.dataset.role = 'selectRangePreset';
			btn.dataset.presetKey = preset.key;
			btn.textContent = preset.title;

			if( curFrom === preset.from && curTo === preset.to ){

				btn.classList.add( 'is-selected' );

			}

			bar.append( btn );

		}

		// Вставляем панель целых периодов самой первой (над календарём и точечными пресетами)
		pickerNode.prepend( bar );

	}

	selectRangePreset( btn, presets = this.getRangePresets() ){

		let preset = presets.find( p => p.key === btn.dataset.presetKey );

		if( !preset ) return;

		this.applyRangePreset( preset );

	}

	async applyRangePreset( preset ){

		let fromChild = this.getChild( 'from' );
		let toChild   = this.getChild( 'to' );

		if( !fromChild || !toChild ) return;

		this.#syncChildrenRangeTokens();

		// Закрываем открытый календарь у активного ребёнка, если он открыт
		fromChild.modifiers?.dateCalendarPicker?.removePopover?.();
		toChild.modifiers?.dateCalendarPicker?.removePopover?.();

		// Выставляем токены в оба инпута (в изолированный контекст isolator)
		fromChild.setDataValue( preset.from, true );
		toChild.setDataValue( preset.to, true );

		// Коммитим транзакцию композита и сворачиваемся в <label>
		await this.tryCommit( 'selectRangePreset' );

	}

	#resolveChildIso( child, baseDate = new Date() )
	{

		if( !child ) return '';

		// В процессе редактирования берём текущее значение из инпута (включая введённый токен)
		let raw = this.isEditing()
			? child.normalizeValue( child.value )
			: child.dataValue;

		if( core.isEmpty( raw ) ) return '';

		if( dateUtils.isRelativeToken( raw ) ){

			return dateUtils.resolveRelativeIso( raw, this.prop.format ?? 'date', baseDate ) ?? '';

		}

		return raw;

	}

	#parseComparableTimestamp( isoValue )
	{

		if( core.isEmpty( isoValue ) ) return null;

		let str = String( isoValue ).trim();

		let normalized = /^\d{4}-\d{2}-\d{2}$/.test( str )
			? `${str}T00:00:00`
			: str;

		let time = Date.parse( normalized );

		return Number.isNaN( time ) ? null : time;

	}

	#syncRangeTokensToChildren( fromChild, toChild )
	{

		let rangePresets = this.getRangePresets();

		let sync = ( child, side ) => {

			let modifier = child?.modifiers?.dateRelativePresets;

			if( !modifier ) return;

			let tokens = rangePresets
				.map( p => p[ side ] )
				.filter( t => dateUtils.isRelativeToken( t ) );

			modifier.addTokens( tokens );

		};

		sync( fromChild, 'from' );
		sync( toChild,   'to' );

	}

	#syncChildrenRangeTokens()
	{

		this.#syncRangeTokensToChildren(
			this.getChild( 'from' ),
			this.getChild( 'to' )
		);

	}


	async validateComposite(){

		let fromChild = this.getChild( 'from' );
		let toChild   = this.getChild( 'to' );

		let fromVal = fromChild?.value;
		let toVal   = toChild?.value;

		let hasFrom = core.isFilled( fromVal );
		let hasTo   = core.isFilled( toVal );

		if( fromChild && !fromChild.validate( fromVal ) ){

			return 'Некорректная дата начала периода';

		}

		if( toChild && !toChild.validate( toVal ) ){

			return 'Некорректная дата окончания периода';

		}

		if( !this.prop.allowOpenBounds && hasFrom !== hasTo ){

			return hasFrom
				? 'Укажите дату окончания периода'
				: 'Укажите дату начала периода';

		}

		if( hasFrom && hasTo ){

			let now = new Date();
			let fromIso = this.#resolveChildIso( fromChild, now );
			let toIso   = this.#resolveChildIso( toChild, now );

			let fromTs = this.#parseComparableTimestamp( fromIso );
			let toTs   = this.#parseComparableTimestamp( toIso );

			if( fromTs !== null && toTs !== null && fromTs > toTs ){

				return 'Дата начала не может быть позже даты окончания';

			}

		}

		return true;

	}

	formatChildrenDisplayValue( children = this.controlsList ){

		let fromChild = children?.find( c => c.prop?.name === 'from' );
		let toChild   = children?.find( c => c.prop?.name === 'to' );

		let fromRaw = fromChild ? ( this.isEditing() ? fromChild.normalizeValue( fromChild.value ) : fromChild.dataValue ) : '';
		let toRaw   = toChild   ? ( this.isEditing() ? toChild.normalizeValue( toChild.value )   : toChild.dataValue )   : '';

		// Проверяем, образуют ли (from, to) единый именованный пресет периода (например, 'Этот месяц' или 'Сегодня')
		if( core.isFilled( fromRaw ) && core.isFilled( toRaw ) ){

			let matchedRange = this.getRangePresets().find(
				p => p.from === fromRaw && p.to === toRaw
			);

			if( matchedRange ){

				return matchedRange.title;

			}

		}

		let fromText = fromChild?.displayValue ?? '';
		let toText   = toChild?.displayValue ?? '';

		let hasFrom = core.isFilled( fromText );
		let hasTo   = core.isFilled( toText );

		if( hasFrom && hasTo ){

			return `${fromText} ${this.prop.rangeSeparator} ${toText}`;

		}

		if( hasFrom ){

			return `от ${fromText}`;

		}

		if( hasTo ){

			return `до ${toText}`;

		}

		return '';

	}

	getResolvedRange( baseDate = new Date() ){

		let fromChild = this.getChild( 'from' );
		let toChild   = this.getChild( 'to' );

		if( fromChild && toChild ){

			return {
				from: this.#resolveChildIso( fromChild, baseDate ),
				to:   this.#resolveChildIso( toChild, baseDate )
			};

		}

		// Если контрол в режиме покоя (дети не смонтированы в DOM), читаем через valueByPath
		let basePath = this.prop.pathData ?? this.prop.name;
		let pathFrom = this.prop.pathFrom ?? `${basePath}.from`;
		let pathTo   = this.prop.pathTo   ?? `${basePath}.to`;
		let format   = this.prop.format   ?? 'date';

		let resolveRaw = ( raw ) => {

			if( core.isEmpty( raw ) ) return '';

			if( dateUtils.isRelativeToken( raw ) ){

				return dateUtils.resolveRelativeIso( raw, format, baseDate ) ?? '';

			}

			return raw;

		};

		let rawFrom = valueByPath.get( this.opts, pathFrom, '' );
		let rawTo   = valueByPath.get( this.opts, pathTo, '' );

		return {
			from: resolveRaw( rawFrom ),
			to:   resolveRaw( rawTo )
		};

	}

}

bobber.controls.register( 'bobber.dateRange', DateRange );


//console.log( '[ DateRange:: Инициализация модуля ]' );

export { DateRange };

/* Описание, Примеры, Examples

	=============================================================================
	ОБЩАЯ СПЕЦИФИКАЦИЯ КОНТРОЛА ( bobber.dateRange )
	=============================================================================
	Составной транзакционный контрол ввода периода ( на базе bobber.compositeControl ).
	Внутри содержит два дочерних контрола bobber.dateInput: 'from' и 'to'.

	ОСОБЕННОСТИ:
	- По умолчанию пишет в `${pathData}.from` и `${pathData}.to` ( или в явные `pathFrom` / `pathTo` ).
	- В выпадающем календаре рендерит панель быстрого выбора целых периодов в один клик:
	  «Сегодня», «Вчера», «Эта неделя», «Этот месяц», «Прошлый месяц», «Этот год».
	- Для левого поля ('from') по умолчанию подбираются точечные пресеты начала ('startOfToday', 'startOfMonth' и др.),
	  для правого ('to') — пресеты конца ('endOfToday', 'endOfMonth' и др.).
	- В режиме покоя схлопывает известные пары пресетов в единое название периода:
	  { from: 'startOfMonth', to: 'endOfMonth' } -> «Этот месяц»,
	  { from: 'startOfYear', to: '2026-12-31' } -> «Начало года — 31.12.2026»
	  { from: '', to: 'endOfMonth' } -> «до Конец месяца».
	- Метод `control.getResolvedRange( baseDate )` возвращает `{ from, to }` с вычисленными ISO-датами.


	=============================================================================
	ВАРИАНТ 1: Период с относительными датами и открытыми границами ( по умолчанию )
	=============================================================================
	presetPeriod: {
		name: "presetPeriod",
		type: "bobber.dateRange",				-> Тип контрола в фабрике bobber.controls
		title: "Период отчёта",					-> Заголовок, выводится в легенду
		format: "date",							-> Режим дочерних DateInput: date, datetime, month, year, time. default - 'date'
		layout: "stacked",						-> Раскладка legend/body: inline, stacked, adaptive. default - 'stacked'
		childrenLayout: "adaptive",				-> Раскладка вложенных полей: inline, stacked, adaptive. default - 'adaptive'
		presets: true,							-> Включает пресеты периодов и границ. default - true
		allowOpenBounds: true,					-> Разрешать ввод только одной границы ( «от ...» / «до ...» ). default - true
		rangeSeparator: "—",					-> Разделитель в режиме просмотра. default - '—'
		buttons: { clear: true },
		pathData: "data.presetPeriod",			-> Запишет объект { from, to } в data.presetPeriod
		placeholder: "Не указан",
		placeholderFrom: "От",					-> Плейсхолдер левого поля. default - 'От'
		placeholderTo: "До"						-> Плейсхолдер правого поля. default - 'До'
	},


	=============================================================================
	ВАРИАНТ 2: Строгий закрытый интервал с плоскими путями ( pathFrom / pathTo )
	=============================================================================
	// Запрещает сохранение, если заполнена только одна граница, и проверяет from <= to
	strictPeriod: {
		name: "strictPeriod",
		type: "bobber.dateRange",
		title: "Срок действия договора",
		format: "date",
		allowOpenBounds: false,					-> Обязательны обе границы ( от и до )
		pathFrom: "data.dateFrom",				-> Пишет напрямую в data.dateFrom ( без вложенного объекта )
		pathTo: "data.dateTo"					-> Пишет напрямую в data.dateTo
	},


	=============================================================================
	ВАРИАНТ 3: Интервал даты и времени ( format: 'datetime' )
	=============================================================================
	// Для datetime токен 'startOfToday' -> «Начало дня» (00:00:00), 'endOfToday' -> «Конец дня» (23:59:59),
	// а в паре { from: 'startOfToday', to: 'endOfToday' } отображается как «Сегодня» (в стейте UTC '...Z')
	shiftPeriod: {
		name: "shiftPeriod",
		type: "bobber.dateRange",
		title: "Период смены",
		format: "datetime",
		pathData: "data.shiftPeriod"
	},


	=============================================================================
	ВАРИАНТ 4: Диапазон месяцев / годов и ограничение пресетов
	=============================================================================
	quarterPeriod: {
		name: "quarterPeriod",
		type: "bobber.dateRange",
		title: "Диапазон месяцев",
		format: "month",						-> Вывод: «Январь 2026г. — Март 2026г.»
		displayPattern: "MMMM YYYYг.",
		presetsFrom: [ "startOfMonth", "startOfLastMonth", "startOfYear" ],
		presetsTo:   [ "endOfMonth", "endOfLastMonth", "endOfYear" ],
		pathData: "data.quarterPeriod"
	},


	=============================================================================
	ВАРИАНТ 5: Подписка на фиксацию периода и получение вычисленных дат
	=============================================================================
	// ВНИМАНИЕ: событие 'data-changed' всплывает сначала от дочерних 'from'/'to',
	// поэтому в обработчике композита проверяем sourceCtrl === rangeCtrl
	handlers.control( "presetPeriod", "data-changed", ( el, ctx ) => {

		let rangeCtrl  = bobber.nodeContexter.get( el );
		let sourceCtrl = ctx.originalEvent.detail.control;

		if( sourceCtrl !== rangeCtrl ) return;

		let rawInState    = realAppState.data.presetPeriod;	// Например: { from: 'startOfMonth', to: 'endOfMonth' }
		let resolvedRange = rangeCtrl.getResolvedRange();	// Например: { from: '2026-12-01', to: '2026-12-31' }

	}, dialog, "Dialog" );


*/