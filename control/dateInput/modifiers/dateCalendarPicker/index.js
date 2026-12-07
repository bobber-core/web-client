
// import '/lib/bobber/control/dateInput/modifiers/dateCalendarPicker/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseModifier } from '/lib/bobber/control/atoms/baseModifier/index.js';

import { SelectionPopover } from '/lib/bobber/control/selectionPopover/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';

import { Tooltip } from '/lib/bobber/control/tooltip/index.js';

import { dateUtils } from '/lib/bobber/control/dateInput/dateUtils.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";

let { pad2, pad4, LOCALIZED_MONTHS, LOCALIZED_WEEKDAYS } = dateUtils;

let setClassIf = ( node, className, predicate ) => {

	let isActive = typeof predicate === 'function' ? predicate() : predicate;

	node.classList.toggle( className, Boolean( isActive ) );

};


class DateCalendarRenderer{

	renderFactories = {
		'years': () => this.renderYears(), 
		'year':  () => this.renderMonths(), 
		'month': () => this.renderDays(), 
		'time':  () => this.renderTime()
	};


	constructor( hub ){

		this.hub = hub;

	}


	render(){

		let { hub } = this;


		let calendarPickerNode = controlCore.buildControlArea( hub.datasetArea.picker, 'div', hub );

		calendarPickerNode.dataset.mode = hub.mode;


		let fragment = this.renderFactories[ hub.mode ]?.();

		if( fragment ) calendarPickerNode.append( fragment );

		// Сообщаем модификаторам контрола, что DOM пикера собран
		EventHandlers.emit( hub.control.container, 'calendar-picker-rendered', {
			control: hub.control,
			pickerNode: calendarPickerNode,
			mode: hub.mode
		});

		hub.host.render( calendarPickerNode );

	}


	buildHeader( title, { canDrillUp = true, showNav = true } = {} ){

		let header = controlCore.buildControlArea( 'header', 'div' );

		if( showNav ){

			header.insertAdjacentHTML( 'beforeend',
				`<button name="prev" data-role="nav">
					<i class="glyphicon glyphicon-chevron-left"></i>
				</button>`
			);

		}


		let button = document.createElement( 'button' );

		button.dataset.role = "title";

		if( canDrillUp ){

			button.name = 'drillUp';

		}

		button.textContent = title;

		header.append( button );


		if( showNav ){

			header.insertAdjacentHTML( 'beforeend',
				`<button name="next" data-role="nav">
					<i class="glyphicon glyphicon-chevron-right"></i>
				</button>`
			);

		}

		return header;

	}

	renderYears(){

		let { hub } = this;

		let year = hub.viewDate.getFullYear();

		let start = year - ( year % 10 ), end = start + 9;
		
		let fragment = document.createDocumentFragment();

		fragment.append( this.buildHeader( `${start} - ${end}г.`, { canDrillUp: false } ) );

		let grid = controlCore.buildControlArea( 'grid', 'div' );
		grid.className = 'years';

		let nowYear = new Date().getFullYear();

		let selYear = hub.parseCurrentValue()?.getFullYear();

		for( let y = start - 1; y <= end + 2; y++ ){

			let cell = document.createElement( 'button' );

			cell.name = 'selectYear';
			cell.dataset.year = y;
			cell.textContent = y;
			
			setClassIf( cell, 'is-muted', y < start || y > end );
			setClassIf( cell, 'is-today', y === nowYear );
			setClassIf( cell, 'is-selected', y === selYear );

			grid.append( cell );

		}

		fragment.append( grid );
		
		return fragment;

	}

	renderMonths(){

		let { hub } = this;

		let year = hub.viewDate.getFullYear();

		let fragment = document.createDocumentFragment();

		fragment.append( this.buildHeader( `${year}г.`, { canDrillUp: true } ) );

		let grid = controlCore.buildControlArea( 'grid', 'div' );
		grid.className = 'months';

		let now = new Date();
		let sel = hub.parseCurrentValue();

		LOCALIZED_MONTHS.forEach( ( name, idx ) => {

			let cell = document.createElement( 'button' );
			cell.name = 'selectMonth';
			cell.dataset.month = idx;
			cell.textContent = name;

			setClassIf( cell, 'is-today',    year === now.getFullYear() && idx === now.getMonth() );
			setClassIf( cell, 'is-selected', sel && year === sel.getFullYear() && idx === sel.getMonth() );

			grid.append( cell );

		});

		fragment.append( grid );

		return fragment;

	}

	renderDays(){

		let { hub } = this;
		
		let year = hub.viewDate.getFullYear();
		let month = hub.viewDate.getMonth();

		let fragment = document.createDocumentFragment();
		
		fragment.append( this.buildHeader( `${LOCALIZED_MONTHS[ month ]} ${year}г.`, { canDrillUp: true } ) );

		let weekHeader = controlCore.buildControlArea( 'weekdays', 'div' );

		LOCALIZED_WEEKDAYS.forEach( ( dayName, idx ) => {

			let node = document.createElement( 'div' );
			
			setClassIf( node, 'is-weekend', idx >= 5 );

			node.textContent = dayName;

			weekHeader.append( node );

		});

		fragment.append( weekHeader );

		let grid = controlCore.buildControlArea( 'grid', 'div' );
		grid.className = 'days';

		let firstDay = new Date( year, month, 1 );
		let startOffset = ( firstDay.getDay() + 6 ) % 7;
		let lastDay = new Date( year, month + 1, 0 );
		let endOffset = 6 - ( ( lastDay.getDay() + 6 ) % 7 );

		let total = startOffset + lastDay.getDate() + endOffset;
		let now = new Date(), sel = hub.parseCurrentValue();

		for( let i = 0; i < total; i++ ){

			let d = new Date( year, month, 1 - startOffset + i );

			let cell = document.createElement( 'button' );
			cell.name = 'selectDay';
			cell.dataset.year = d.getFullYear();
			cell.dataset.month = d.getMonth();
			cell.dataset.day = d.getDate();
			cell.textContent = pad2( d.getDate() );
			
			setClassIf( cell, 'is-muted',    d.getMonth() !== month );
			setClassIf( cell, 'is-weekend',  d.getDay() === 0 || d.getDay() === 6 );
			setClassIf( cell, 'is-today',    d.toDateString() === now.toDateString() );
			setClassIf( cell, 'is-selected', sel && d.toDateString() === sel.toDateString() );

			grid.append( cell );

		}

		fragment.append( grid );

		if( hub.format === 'datetime' ){

			let h = pad2( hub.viewDate.getHours() );
			let m = pad2( hub.viewDate.getMinutes() );
			let s = pad2( hub.viewDate.getSeconds() );

			let dateSwitch = controlCore.buildControlArea( 'date-switch', 'div' );

			dateSwitch.innerHTML =
				`<button name="toTime">
					<i class="bi bi-clock"></i>
					<span>${h}:${m}:${s}</span>
				</button>`;

			fragment.append( dateSwitch );

		}

		return fragment;

	}

	renderTime(){

		let { hub } = this;

		let fragment = document.createDocumentFragment();

		if( hub.format === 'datetime' ){

			let y = pad4( hub.viewDate.getFullYear() );
			let m = pad2( hub.viewDate.getMonth() + 1 );
			let d = pad2( hub.viewDate.getDate() );

			let dateSwitch = controlCore.buildControlArea( 'date-switch', 'div' );

			dateSwitch.innerHTML =
				`<button name="toDate">
					<i class="bi bi-calendar2-date"></i>
					<span>${y}.${m}.${d}</span>
				</button>`;

			fragment.append( dateSwitch );

		}

		// 1. Вкладки: Часы / Минуты / Секунды
		let tabs = controlCore.buildControlArea( 'time-tabs', 'div' );

		const units = [
			{ key: 'hours',   label: 'Часы',    val: hub.viewDate.getHours() },
			{ key: 'minutes', label: 'Минуты',  val: hub.viewDate.getMinutes() },
			{ key: 'seconds', label: 'Секунды', val: hub.viewDate.getSeconds() }
		];

		units.forEach( unit => {

			let tab = document.createElement( 'button' );
			tab.name = 'selectTimeUnit';
			tab.dataset.unit = unit.key;

			setClassIf( tab, 'is-active', hub.timeUnit === unit.key );

			tab.innerHTML = `<small>${unit.label}</small><strong>${pad2( unit.val )}</strong>`;

			tabs.append( tab );

		});

		fragment.append( tabs );

		// 2. Тело выбора: матрица 6x4 для часов или Десятки (3x2) + Единицы (5x2)
		let body = controlCore.buildControlArea( 'time-body', 'div' );

		if( hub.timeUnit === 'hours' ){

			let curHour = hub.viewDate.getHours();
			let grid = controlCore.buildControlArea( 'grid', 'div' );
			grid.className = 'hours';

			for( let h = 0; h < 24; h++ ){

				let cell = document.createElement( 'button' );
				cell.name = 'selectHour';
				cell.dataset.value = h;
				cell.textContent = pad2( h );
				setClassIf( cell, 'is-selected', h === curHour );
				grid.append( cell );

			}

			body.append( grid );

		} else {

			let curVal = hub.timeUnit === 'minutes'
				? hub.viewDate.getMinutes()
				: hub.viewDate.getSeconds();

			let activeTen = Math.floor( curVal / 10 ) * 10;

			// Верхний блок: десятки (00, 10, 20, 30, 40, 50)
			let tensGrid = controlCore.buildControlArea( 'grid', 'div' );
			tensGrid.className = 'tens';

			for( let t = 0; t < 60; t += 10 ){

				let cell = document.createElement( 'button' );
				cell.name = 'selectTimeTen';
				cell.dataset.value = t;
				cell.textContent = pad2( t );
				setClassIf( cell, 'is-ten-active', t === activeTen );
				tensGrid.append( cell );

			}

			body.append( tensGrid );

			// Нижний блок: точные значения выбранного десятка (0..9)
			let onesGrid = controlCore.buildControlArea( 'grid', 'div' );
			onesGrid.className = 'ones';

			for( let i = activeTen; i < activeTen + 10; i++ ){

				let cell = document.createElement( 'button' );
				cell.name = 'selectTimeOne';
				cell.dataset.value = i;
				cell.textContent = pad2( i );
				setClassIf( cell, 'is-selected', i === curVal );
				onesGrid.append( cell );

			}

			body.append( onesGrid );

		}

		fragment.append( body );

		// 3. Футер: Сейчас + Сохранить
		let footer = controlCore.buildControlArea( 'footer', 'div' );
		footer.innerHTML =
			`<button name="setNowTime">Сейчас</button>
			 <button name="confirmTime" data-role="primary">
				<i class="glyphicon glyphicon-ok"></i>
				<span>Сохранить</span>
			 </button>`;

		fragment.append( footer );

		return fragment;

	}	

}

class DateCalendarActions{

	constructor( hub ){

		this.hub = hub;

	}


	handleClick( e ){

		let btn = e.target.closest( 'button[name]' );

		if( !btn ) return;

		e.preventDefault();

		e.stopPropagation();

		this[ btn.name ]?.( btn );

	}


	prev(){

		this.shiftViewDate( -1 );

	}

	next(){

		this.shiftViewDate( 1 );

	}

	shiftViewDate( dir ){

		let { hub } = this;

		if( hub.mode === 'years' ){

			hub.viewDate.setFullYear( hub.viewDate.getFullYear() + dir * 10 );

		} else

		if( hub.mode === 'year' ){

			hub.viewDate.setFullYear( hub.viewDate.getFullYear() + dir );

		} else

		if( hub.mode === 'month' ){

			hub.viewDate.setMonth( hub.viewDate.getMonth() + dir );

		}

		hub.renderer.render();

	}

	drillUp(){

		let { hub } = this;

		if( hub.mode === 'time' && hub.format === 'datetime' ){

			hub.mode = 'month';

		} else

		if( hub.mode === 'month' ){

			hub.mode = 'year';

		} else

		if( hub.mode === 'year' ){

			hub.mode = 'years';

		}

		hub.renderer.render();

	}

	toTime(){

		this.hub.mode = 'time';
		this.hub.timeUnit = 'hours';
		this.hub.renderer.render();

	}

	toDate(){

		this.hub.mode = 'month';
		this.hub.renderer.render();

	}

	selectYear( btn ){

		let { hub } = this;

		hub.viewDate.setFullYear( Number( btn.dataset.year ) );

		if( hub.format === 'year' ){

			hub.commitDate( hub.viewDate );

		} else {

			hub.mode = 'year';

			hub.renderer.render();

		}

	}

	selectMonth( btn ){

		let { hub } = this;

		hub.viewDate.setDate( 1 );
		hub.viewDate.setMonth( Number( btn.dataset.month ) );

		if( hub.format === 'month' ){

			hub.commitDate( hub.viewDate );

		} else {

			hub.mode = 'month';

			hub.renderer.render();

		}

	}

	selectDay( btn ){

		let { hub } = this;

		hub.viewDate.setFullYear(
			Number( btn.dataset.year ),
			Number( btn.dataset.month ),
			Number( btn.dataset.day )
		);

		if( hub.format === 'datetime' ){

			hub.mode = 'time';

			hub.timeUnit = 'hours';

			hub.renderer.render();

		} else {

			hub.commitDate( hub.viewDate );

		}

	}

	timeStep( btn ){

		let { hub } = this;

		let unit = btn.dataset.unit;

		let step = Number( btn.dataset.step );

		let max = unit === 'hours' ? 23 : 59;

		let getters = { hours: 'getHours', minutes: 'getMinutes', seconds: 'getSeconds' };

		let cur = hub.viewDate[ getters[ unit ] ]();

		hub.setTimeUnit( unit, ( cur + step + max + 1 ) % ( max + 1 ) );

		hub.renderer.render();

	}

	confirmTime(){

		this.hub.commitDate( this.hub.viewDate );

	}

	selectTimeUnit( btn ){

		let { hub } = this;

		hub.timeUnit = btn.dataset.unit;

		hub.renderer.render();

	}

	selectHour( btn ){

		let { hub } = this;

		hub.setTimeUnit( 'hours', Number( btn.dataset.value ) );

		hub.timeUnit = 'minutes';

		hub.renderer.render();

	}

	selectTimeTen( btn ){

		let { hub } = this;

		hub.setTimeUnit( hub.timeUnit, Number( btn.dataset.value ) );

		hub.renderer.render();

	}

	selectTimeOne( btn ){

		let { hub } = this;

		hub.setTimeUnit( hub.timeUnit, Number( btn.dataset.value ) );

		if( hub.timeUnit === 'minutes' ){

			hub.timeUnit = 'seconds';

			hub.renderer.render();

		} else {

			this.confirmTime();

		}

	}

	setNowTime(){

		let { hub } = this;

		let now = new Date();

		hub.setTimeUnit( 'hours', now.getHours() );
		hub.setTimeUnit( 'minutes', now.getMinutes() );
		hub.setTimeUnit( 'seconds', now.getSeconds() );
		hub.renderer.render();

	}

}


class DroplistCalendarHost {

	selectionPopover = new SelectionPopover();

	constructor( hub ){

		this.hub = hub;

		hub.control.wait.controlReady.callWhenReady( () => {

			hub.control.eventHandlers.area( hub.datasetArea.picker, 'click', ( area, ctx ) => {

				if( bobber.elementInstances.get( area ) !== hub ) return;

				hub.actions.handleClick( ctx.originalEvent );

			}, hub, scopeNameClass );

		});
		
		

	}

	get anchorNode(){

		return this.hub.control.nodes.fieldGroup;

	}

	render( calendarPickerNode ){

		let popoverNode = this.selectionPopover.getContainer( this.anchorNode );

		popoverNode.setAttribute( 'tabindex', '-1' );

		if( popoverNode.contains( document.activeElement ) ){

			popoverNode.focus();

		}

		popoverNode.replaceChildren( calendarPickerNode );

	}

	isOpen(){

		return this.selectionPopover.isOpen();

	}

	close(){

		this.selectionPopover.removeContainer();

	}

}

class TooltipCalendarHost {

	tooltip = null;

	constructor( hub ){

		this.hub = hub;

	}

	get anchorNode(){

		return this.hub.control.nodes.fieldGroup;

	}

	render( calendarPickerNode ){

		if( !this.tooltip ){

			let tooltipProp = {
				id: `tooltipDateCalendarPicker`,
				placement: this.hub.config.pickerPlacement ?? 'bottom-center',
				className: 'is-calendar-picker',
				backdropLocked: false
			};

			let open = ( e ) => {

				let { signal } = e.tooltip.eventControl;
				
				let main = e.tooltip.nodes.main;

				main.dataset.area = 'date-calendar-host-container';
				main.setAttribute( 'tabindex', '-1' );
				main.replaceChildren( calendarPickerNode );

				// Перехватываем клики внутри main до того, как сработает stopPropagation у Tooltip
				main.addEventListener( 'click', ev => {

					this.hub.actions.handleClick( ev );

				}, { signal } );

			};

			let close = () => {

				this.tooltip = null;

			};

			this.tooltip = Tooltip.show( tooltipProp, { open, close }, this.anchorNode );

		} else {

			let main = this.tooltip.nodes.main;

			if( main.contains( document.activeElement ) ){

				main.focus();

			}

			main.replaceChildren( calendarPickerNode );

		}

	}

	isOpen(){

		return Boolean( this.tooltip?.container?.matches?.( ':popover-open' ) );

	}

	close(){

		if( !this.tooltip ) return;

		let instance = this.tooltip;

		this.tooltip = null;

		instance.close( 'programmatic' );

	}

}

const CALENDAR_HOSTS = {

	droplist: DroplistCalendarHost,

	tooltip: TooltipCalendarHost,

	newHost( config, hub ){

		let hostType = config.pickerContainer ?? 'droplist';

		let HostClass = this[ hostType ] ?? DroplistCalendarHost;

		return new HostClass( hub );

	}

};



let scopeNameClass = 'DateInput:CalendarPickerModifier';

class DateCalendarPickerModifier extends BaseModifier {

	host = null;

	renderer = null;

	actions = null;

	datasetArea = {
		picker: 'calendar-picker'
	};

	viewDate = null;

	mode = null;

	format = null;

	timeUnit = 'hours';

	constructor( config, control, sequenceNumber ){

		super( config, control, sequenceNumber );


		config.showUponActivation ??= true; // Показывать список выбора при активации контрола

		this.format = this.control.prop.format;


		this.renderer = new DateCalendarRenderer( this );

		this.actions = new DateCalendarActions( this );

		this.host = CALENDAR_HOSTS.newHost( config, this );


		control.wait.controlReady.callWhenReady( () => {

			this.subscribeEventHandlers();

		});

	}


	subscribeEventHandlers(){

		let handlers = this.control.eventHandlers;

		handlers.button( 'calendar', 'click', ( button ) => {

			if( bobber.elementInstances.get( button ) !== this.control ) return;

			if( this.control.prop.readOnly ) return;

			this.control.focus();

			core.queueMacrotask( () => {

				if( this.host.isOpen() ) return;

				this.openCalendar();

			});

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'control-modifiers-ready', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			await this.control.addModifier({
				name: 'inputVirtualKeyboard',
				path: '/lib/bobber/control/input/'
			});

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-activate-editing', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			let { reason } = ctx.originalEvent.detail;

			if( this.config.showUponActivation && reason !== 'programmatic' ){

				this.openCalendar();

			}

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-deactivate-editing', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( ctx.isStopped ) return;

			this.removePopover();

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'input-editing', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( !this.host.isOpen() ) return;

			let parsed = this.parseCurrentValue();

			if( parsed ){

				this.viewDate = parsed;

				this.renderer.render();

			}

		}, this, scopeNameClass );

		handlers.control( `${this.name}`, 'data-changed', ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this.control ) return;

			if( ctx.originalEvent.detail.reason !== 'clear' ) return;

			if( !this.host.isOpen() ) return;

			this.viewDate = new Date();

			this.renderer.render();

		}, this, scopeNameClass );

	}


	openCalendar__delete(){ // -- 2026-12-14 / При добавлении пресетов

		this.viewDate = this.parseCurrentValue() ?? new Date();

		this.mode = this.getInitialMode();

		this.timeUnit = 'hours';

		this.renderer.render();

	}

	async openCalendar(){

		await this.control.wait.controlReady.getWhenReady();

		if( !this.control.isEditing() ) return;

		this.viewDate = this.parseCurrentValue() ?? new Date();

		this.mode = this.getInitialMode();

		this.timeUnit = 'hours';

		this.renderer.render();

	}

	getInitialMode(){
		let format = this.format ?? 'date';
		if( format === 'year' ) return 'years';
		if( format === 'month' ) return 'year';
		if( format === 'time' ) return 'time';
		return 'month';
	}

	parseCurrentValue(){

		let raw = String( this.control.value ?? '' ).trim();

		if( !raw ) return null;


		// Если парсер вернул относительный токен (например, 'startOfMonth'), резолвим его в Date для подсветки в календаре
		if( dateUtils?.isRelativeToken( raw ) ){

			return dateUtils.resolveRelativeDate( raw, this.format ?? 'date' );

		}


		let iso = this.control.formatConfig.parse( raw );

		if( !iso ) return null;

		let format = this.format ?? 'date';

		if( format === 'time' ){

			let timePart = iso.split( 'T' )[ 1 ];

			let now = new Date();

			let y = pad4( now.getFullYear() );

			let m = pad2( now.getMonth() + 1 );

			let d = pad2( now.getDate() );

			let dt = new Date( `${y}-${m}-${d}T${timePart}` );

			return isNaN( dt.getTime() ) ? null : dt;

		}


		if( /^\d{4}-\d{2}-\d{2}$/.test( iso ) ){

			let [ y, m, d ] = iso.split( '-' ).map( Number );

			return new Date( y, m - 1, d, 0, 0, 0 );

		}


		let dt = new Date( iso );

		return isNaN( dt.getTime() ) ? null : dt;

	}


	commitDate( date ){

		let iso = dateUtils.toStorageIso( date, this.format ?? 'date' );

		let displayStr = this.control.getDisplayValue( iso );

		this.control.setValue( displayStr, true );

		this.control.deactivateEditing( { reason: 'selectCalendarDate', value: iso } );

	}

	setTimeUnit( unit, val ){
		if( unit === 'hours' ) this.viewDate.setHours( val );
		if( unit === 'minutes' ) this.viewDate.setMinutes( val );
		if( unit === 'seconds' ) this.viewDate.setSeconds( val );
	}

	addAction( name, handler ){

		if( typeof handler === 'function' ){

			this.actions[ name ] = handler;

		}

		return this;

	}

	removePopover(){

		this.host.close()

	}

	disconnect(){

		this.removePopover();

	}

}

bobber.modifiers.register( 'dateCalendarPicker', DateCalendarPickerModifier );




bobber.eventHandlerTypes.register( 'calendar-picker-rendered', e => {

	let { currentTarget, target } = e;

	let selector = '[data-control]';
	let element = target.closest( selector );

	while( element && currentTarget.contains( element ) ){

		let name = element?.dataset?.control;

		if( name ){

			let command = `control:calendar-picker-rendered[${name}]`;
			EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

		}

		element = element.parentElement?.closest( selector );

	}

});


console.log( '[ DateCalendarPickerModifier:: Инициализация модуля ]' );

export default DateCalendarPickerModifier;
