// import { DateRange } from '/lib/bobber/control/dateRange/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { CompositeControl } from '/lib/bobber/control/atoms/compositeControl/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';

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

	nodes = {
		bar: null
	};

	constructor( prop, opts, parent ){

		prop.placeholder ??= 'Не указан';
		prop.buttons ??= { clear: true };
		prop.format ??= prop.content ?? 'date';
		prop.allowOpenBounds ??= true;
		prop.rangeSeparator ??= '—';
		prop.presets ??= true;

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

		let basePath = prop.pathData ?? prop.name;
		let pathFrom = prop.pathFrom ?? `${basePath}.from`;
		let pathTo   = prop.pathTo   ?? `${basePath}.to`;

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

			this.renderRangePresetsBar( pickerNode, presets );

		}, this, scopeNameClass );

		handlers.control( `${this.prop.name}`, 'input-deactivate-editing', ( el, ctx ) => {

			let childControl = ctx.originalEvent?.detail?.control;

			if( !childControl || childControl === this ) return;
			if( !childControl.closestControl?.( this ) ) return;

			this.destroyRangeBar();

		}, this, 'DateRange' );

	}

	renderRangePresetsBar( pickerNode, presets ){

		let { bar } = this.nodes;

		if( bar ) bobber.abortController.abort( bar );		
		
		bar = this.nodes.bar = controlCore.buildControlArea( 'range-presets', 'div' );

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

			bobber.elementInstances.set( btn, this );

			bar.append( btn );

		}

		let { signal } = bobber.abortController.registerNode( bar );

		bar.addEventListener( 'click', e => {

			let btn = e.target.closest( 'button[data-preset-key]' );

			if( !btn ) return;

			e.preventDefault();
			e.stopPropagation();

			let preset = presets.find( p => p.key === btn.dataset.presetKey );
			if( !preset ) return;

			this.applyRangePreset( preset );

		}, { signal } );

		// Вставляем панель целых периодов самой первой (над календарём и точечными пресетами)
		pickerNode.prepend( bar );

	}

	async applyRangePreset( preset ){

		let fromChild = this.getChild( 'from' );
		let toChild   = this.getChild( 'to' );

		if( !fromChild || !toChild ) return;

		this.destroyRangeBar();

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

	disconnect(){

		this.destroyRangeBar();

		super.disconnect();

	}

	destroyRangeBar(){

		bobber.abortController.abort( this.nodes.rangeBar );

		this.nodes.rangeBar = null;

	}

}

bobber.controls.register( 'bobber.dateRange', DateRange );


console.log( '[ DateRange:: Инициализация модуля ]' );

export { DateRange };

/* Описание, Примеры, Examples

	=============================================================================
	ОБЩАЯ СПЕЦИФИКАЦИЯ КОНТРОЛА ( bobber.dateRange )
	=============================================================================
	Составной транзакционный контрол ввода периода ( на базе bobber.compositeControl ).
	Внутри содержит два дочерних контрола bobber.dateInput: 'from' и 'to'.

	ОСОБЕННОСТИ:
	- По умолчанию пишет в `${pathData}.from` и `${pathData}.to` ( или явные `pathFrom` / `pathTo` ).
	- Поддерживает относительные пресеты дат ( 'today', 'startOfMonth', 'endOfMonth', 'startOfYear', 'endOfYear' и др. ).
	- В режиме покоя схлопывает известные пары пресетов в единое название периода:
	  например, { from: 'startOfMonth', to: 'endOfMonth' } отображается как «Этот месяц»,
	  а произвольная пара { from: 'startOfMonth', to: '2026-12-15' } — как «Начало месяца — 2026.12.15».
	- Метод `control.getResolvedRange()` возвращает объект `{ from, to }` с вычисленными ISO-датами на текущий момент.

	=============================================================================
	ВАРИАНТ 1: Период с относительными датами ( по умолчанию )
	=============================================================================
	period: {
		name: "period",
		type: "bobber.dateRange",				-> Тип контрола в фабрике bobber.controls
		title: "Период",						-> Заголовок, выводится в легенду
		format: "date",							-> Режим дочерних DateInput: date, datetime, month, year, time. default - 'date'
		presets: true,							-> Включает пресеты относительных дат у границ. default - true
		allowOpenBounds: true,					-> Разрешать открытые границы ( «от ...» / «до ...» ). default - true
		buttons: { clear: true },
		pathData: "data.period",				-> Запишет в data.period.from и data.period.to
		placeholder: "Не указан",
		placeholderFrom: "От",					-> Плейсхолдер левого инпута. default - 'От'
		placeholderTo: "До"						-> Плейсхолдер правого инпута. default - 'До'
	},

	=============================================================================
	ВАРИАНТ 2: Фильтр с ограниченным набором пресетов и закрытым диапазоном
	=============================================================================
	reportPeriod: {
		name: "reportPeriod",
		type: "bobber.dateRange",
		title: "Отчётный период",
		format: "date",
		allowOpenBounds: false,
		presetsFrom: [ 'today', 'startOfWeek', 'startOfMonth', 'startOfYear' ],
		presetsTo:   [ 'today', 'endOfWeek', 'endOfMonth', 'endOfYear' ],
		pathFrom: "filter.dateFrom",
		pathTo:   "filter.dateTo"
	}

*/