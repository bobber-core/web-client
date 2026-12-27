// import { Textarea } from '/lib/bobber/control/textarea/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { Tooltip } from '/lib/bobber/control/tooltip/index.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { sanitizerHtml } from '/lib/bobber/utils/sanitizerHtml.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';

import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


class TextareaValidation {

	tooltip = null;

	constructor( hub ){

		this.hub = hub;

	}

	show( message ){

		let { hub } = this;

		hub.container.classList.add( 'is-invalid' );

		this.closeTooltip();

		if( message ){

			this.tooltip = Tooltip.show({
				id: `tooltip-invalid-${hub.prop.name}`,
				placement: 'bottom',
				className: 'is-error',
				backdropLocked: false
			}, {
				open: ( e ) => {
					e.tooltip.displayHTML( `<div data-area="message">${sanitizerHtml( message )}</div>` );
				},
				close: () => {
					this.tooltip = null;
				}
			}, hub.nodes.fieldGroup );

		}

	}

	closeTooltip(){

		if( this.tooltip ){

			let instance = this.tooltip;

			this.tooltip = null;

			instance.close( 'programmatic' );

		}

	}

	destroy(){

		let { hub } = this;

		if( !hub ) return;

		hub.container?.classList.remove( 'is-invalid' );

		this.closeTooltip();

		hub.validation = null;

		this.hub = null;

	}

}


let scopeNameClass = 'Textarea';

class Textarea extends BaseControl {

	nodes = {
		body: null,
		fieldGroup: null,
		skeleton: null,
		textarea: null,
		label: null,
		field: null
	};

	validation = null;

	#isEditing = false;

	#initialValue = null;

	#value = null;

	#lastPointerDownEvent = null;

	constructor( prop, opts, parent ){

		super( prop, opts, parent );

		this.wait.controlReady.incOne();

		if( 'path_data' in prop ) prop[ 'pathData' ] ??= prop.path_data;
		if( 'readonly' in prop ) prop[ 'readOnly' ] ??= prop.readonly;

		prop[ 'buttons' ] ??= {};
		prop[ 'layout' ] ??= 'stacked';
		prop[ 'readOnly' ] ??= false;
		prop[ 'showLegend' ] ??= Boolean( prop?.title );
		prop[ 'pathData' ] ??= prop.name;
		prop[ 'rows' ] ??= 1;
		prop[ 'maxRows' ] ??= null;
		prop[ 'maxHeight' ] ??= null;
		prop[ 'autoResize' ] ??= true;
		prop[ 'resize' ] ??= 'vertical';

		controlCore.registerTwilightProp( 'instanceControl', prop, this );

	}
	
	
	buildContainerNodes(){

		if( this.container ) return this.container;

		let { prop, nodes } = this;

		let { name, title, showLegend, readOnly, className, layout, icon, buttons } = prop;

		let container = this.container = controlCore.buildControlContainer( prop, 'div', this );

		if( className ) container.classList.add( className );

		if( layout ) container.setAttribute( 'data-layout', layout );

		if( readOnly ) container.setAttribute( 'readonly', '' );

		this.applySizeVars( container );

		if( showLegend ){

			let legendNode = controlCore.buildControlArea( 'legend', 'div' );

			legendNode.innerHTML = `<label>${title}:</label>`;

			container.append( legendNode );

		}

		let bodyNode = nodes.body = controlCore.buildControlArea( 'body', 'div' );

		let fieldGroupNode = nodes.fieldGroup = controlCore.buildControlArea( 'field-group', 'div' );

		if( icon ) fieldGroupNode.prepend( controlCore.buildControlButton( { icon } ) );

		let fieldNode = nodes.field = controlCore.buildControlArea( 'field', 'div', this );

		if( !readOnly ) fieldNode.setAttribute( 'tabindex', '0' );

		let labelNode = nodes.label = document.createElement( 'label' );

		labelNode.textContent = this.displayValue;

		if( prop.placeholder ) labelNode.dataset.placeholder = prop.placeholder;

		fieldNode.append( labelNode );

		fieldGroupNode.append( fieldNode );


		let buttonGroupNode = controlCore.buildControlArea( 'button-group', 'div' );

		if( 'clear' in buttons ){

			buttonGroupNode.append( controlCore.buildControlButton( { role: 'clear', title: '✖', tooltip: 'Очистить' } ) );

		}

		if( buttonGroupNode.children.length ){

			fieldGroupNode.append( buttonGroupNode );

		}


		bodyNode.append( fieldGroupNode );

		container.append( bodyNode );

		return container;

	}

	applySizeVars( target = this.container ){

		if( !target ) return;

		let { rows, maxRows, resize } = this.prop;

		if( Number.isFinite( rows ) && rows > 0 ){

			target.style.setProperty( '--textarea-rows', String( rows ) );

		}

		if( Number.isFinite( maxRows ) && maxRows > 0 ){

			target.style.setProperty( '--textarea-max-rows', String( maxRows ) );

		}

		if( resize ){

			target.style.setProperty( '--textarea-resize', resize );

		}

	}


	adjustHeight(){

		let { textarea } = this.nodes;

		if( !textarea || !this.prop.autoResize ) return;

		if( textarea.scrollHeight === 0 ){

			requestAnimationFrame( () => this.adjustHeight() );

			return;

		}

		textarea.style.height = 'auto';

		textarea.style.height = `${textarea.scrollHeight}px`;

	}



	buildTextareaNode( e ){

		let { container, prop, nodes } = this;

		let textarea = nodes.textarea = document.createElement( 'textarea' );

		textarea.setAttribute( 'tabindex', '-1' );

		textarea.rows = prop.rows;

		if( prop.placeholder ) textarea.placeholder = prop.placeholder;

		if( prop.maxLength ) textarea.maxLength = prop.maxLength;

		textarea.value = this.displayValue;

		let targetOffset = null;

		if( e && e.clientX && e.clientY ){

			if( document.caretPositionFromPoint ){

				let range = document.caretPositionFromPoint( e.clientX, e.clientY );

				targetOffset = range?.offset;

			} else

			if( document.caretRangeFromPoint ){

				let range = document.caretRangeFromPoint( e.clientX, e.clientY );

				targetOffset = range?.startOffset;

			}

		}

		nodes.field.append( textarea );

		this.adjustHeight();

		core.queueMacrotask( () => {

			if( targetOffset !== null ){

				textarea?.setSelectionRange?.( targetOffset, targetOffset );

			}

			textarea?.focus?.();

			this.adjustHeight();

		});

		container.removeAttribute( 'tabindex' );

		container.classList.add( 'focus' );

		return textarea;

	}

	getContainer(){

		let container = this.buildContainerNodes();

		this.#initialValue = this.dataValue;

		this.#value = this.dataValue;

		this.subscribeEventHandlers();

		this.initModifiers();

		this.wait.controlReady.doneOne();

		return container;

	}

	toggleSkeletonState( show ){

		let { skeleton, fieldGroup } = this.nodes;

		if( !fieldGroup ) return;

		if( show ){

			fieldGroup.classList.add( 'is-loading' );

			if( !skeleton ){

				let skeletonNode = this.nodes.skeleton = controlCore.buildControlArea( 'skeleton', 'div' );

				fieldGroup.append( skeletonNode );

			}

		} else {

			fieldGroup.classList.remove( 'is-loading' );

			this.nodes?.skeleton?.remove?.();

			this.nodes.skeleton = null;

		}

	}

	subscribeEventHandlers(){

		let { prop, container } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		handlers.button( 'clear', 'click', ( button ) => {

			if( button.closest( '[data-control]' ) !== container ) return;

			this.clear();

		}, this, scopeNameClass );

		handlers.area( 'field', 'pointerdown', ( area, ctx ) => {

			if( bobber.elementInstances.get( area ) !== this ) return;

			let e = ctx.originalEvent;

			if( prop.readOnly || this.#isEditing ) return;

			if( e.button !== 0 ) return;

			this.#lastPointerDownEvent = e;

		}, this, scopeNameClass );

		handlers.area( 'field', 'focusin', ( area, ctx ) => {

			if( bobber.elementInstances.get( area ) !== this ) return;

			if( prop.readOnly || this.#isEditing ) return;

			let processFocus = () => {

				if( this.#isEditing ) return;

				if( !this.nodes.fieldGroup.contains( document.activeElement ) ) return;

				let pointerEvent = this.#lastPointerDownEvent;

				this.#lastPointerDownEvent = null;

				let reason = pointerEvent ? 'click' : 'focus';

				this.activateEditing( { reason, originalEvent: pointerEvent } );

			};

			let relatedControlContainer = ctx.originalEvent?.relatedTarget?.closest( '[data-control]' );

			let relatedControl = bobber.nodeContexter.get( relatedControlContainer )?.getFocusRoot?.();

			if( relatedControl?.wait?.controlLosesFocus ){

				queueMicrotask( () => {

					relatedControl.wait.controlLosesFocus.callWhenReady( processFocus );

				});

			} else {

				queueMicrotask( processFocus );

			}

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'focusout', ( container, ctx ) => {

			if( container !== this?.container ) return;

			if( ctx.isStopped ) return;

			let { relatedTarget } = ctx.originalEvent;

			if( relatedTarget && container.contains( relatedTarget ) ) return;

			EventHandlers.emit( this.container, 'control-focusout', { control: this, ctx } );

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'control-focusout', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this ) return;

			let { controlLosesFocus } = this.wait;

			controlLosesFocus.incOne();

			let isValid = false;

			try {

				isValid = await this.checkValidity( { reason: 'outFocus' } );

			}

			finally {

				controlLosesFocus.doneOne();

			}

			if( !isValid ){

				ctx.stop();

				return;

			}

			core.queueMacrotask( () => {

				if( !this.#isEditing ) return;

				if( container.contains( document.activeElement ) ) return;

				this.deactivateEditing( { reason: 'outFocus' } );

			}, 20 );

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'input-activate-editing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this ) return;

			let { inputValue = '', initialValue } = ctx.originalEvent.detail;

			let { textarea } = this.nodes;

			if( textarea ){

				textarea.value = inputValue;

				this.adjustHeight();

			}

			this.#initialValue = initialValue;

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'input-deactivate-editing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this ) return;

			this.validation?.destroy();

			let { reason } = ctx.originalEvent.detail;

			this.syncDataValue( reason );

			let standardProcessing = true;

			let beforeDetail = {
				...ctx.originalEvent.detail,
				preventStandard: () => { standardProcessing = false; }
			};

			await EventHandlers.emitAwait( this.nodes.fieldGroup, 'input-before-deactivate', beforeDetail );

			if( !standardProcessing ){

				this.#initialValue = this.dataValue;

				this.syncDisplayValue();

				return;

			}

			let { nodes } = this;
			let { fieldGroup, field, textarea } = nodes;

			if( !prop.readOnly ){

				field.setAttribute( 'tabindex', '0' );

			}

			fieldGroup.removeAttribute( 'tabindex' );

			this.#isEditing = false;

			bobber.abortController.abort( textarea );

			textarea?.remove?.();

			nodes.textarea = null;

			nodes.label.textContent = this.displayValue;

			container.classList.remove( 'focus' );

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'data-changing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this ) return;

			let { finalValue, initialValue } = ctx.originalEvent.detail;

			this.setDataValue( finalValue, false );

			this.#initialValue = initialValue;

			core.queueMacrotask( () => {

				let detail = ctx.originalEvent.detail;

				EventHandlers.emit( this.container, 'data-changed', detail );

			});

		}, this, scopeNameClass );

	}

	activateEditing( detail ){

		this.#isEditing = true;

		let { nodes } = this;

		let { fieldGroup } = nodes;

		nodes.fieldGroup.setAttribute( 'tabindex', '0' );
		nodes.fieldGroup.focus();
		nodes.field.removeAttribute( 'tabindex' );

		let textarea = this.buildTextareaNode( detail?.originalEvent );

		let { signal } = bobber.abortController.registerNode( textarea );

		textarea.addEventListener( 'input', e => {

			this.#value = textarea.value;

			this.adjustHeight();

			this.validation?.destroy();

			EventHandlers.emit( textarea, 'input-editing', { control: this, originalEvent: e } );

		}, { signal } );

		textarea.addEventListener( 'keydown', e => {

			if( e.key === 'Enter' && ( e.ctrlKey || e.metaKey ) ){

				e.preventDefault();
				e.stopPropagation();

				this.deactivateEditing( { reason: 'pressEnter' } );

			} else

			if( e.key === 'Escape' ){

				e.stopPropagation();

				this.#value = this.#initialValue;

				this.deactivateEditing( { reason: 'pressEscape' } );

			} else

			if( e.key === 'Tab' ){

				e.stopPropagation();
				e.preventDefault();

			}

		}, { signal } );

		let inputValue = this.displayValue;

		let initialValue = this.#initialValue;

		EventHandlers.emit( fieldGroup, 'input-activate-editing', { ...detail, control: this, inputValue, initialValue } );

	}

	async deactivateEditing( detail ){

		let { reason } = detail ?? {};

		if( reason !== 'pressEscape' && reason !== 'outFocus' ){

			let isValid = await this.checkValidity( detail );

			if( !isValid ) return;

		}

		EventHandlers.emit( this.nodes.fieldGroup, 'input-deactivate-editing', { ...detail, control: this } );

	}


	setDataValue( value, syncDisplay = false ){

		valueByPath.set( this.opts, this.prop.pathData, value );

		this.setValue( value, syncDisplay );

	}

	setValue( value, syncDisplay = false ){

		this.#value = value;

		if( syncDisplay ){

			this.syncDisplayValue();

		}

	}

	syncDataValue( reason ){

		if( !this.isModified() ) return;

		let finalValue = this.normalizeValue( this.value );

		let { name } = this.prop;

		let initialValue = finalValue;

		let displayValue = this.getDisplayValue( finalValue );

		let detail = { control: this, name, reason, finalValue, displayValue, initialValue };

		EventHandlers.emit( this.container, 'data-changing', detail );

	}

	syncDisplayValue(){

		let { label, textarea } = this.nodes;

		if( label ) label.textContent = this.displayValue;

		if( textarea ){

			textarea.value = this.displayValue;

			this.adjustHeight();

		}

	}

	get dataValue(){

		return valueByPath.get( this.opts, this.prop.pathData, '' );

	}

	get value(){

		return core.isNil( this.#value ) ? this.dataValue : this.#value;

	}

	get displayValue(){

		return this.getDisplayValue( this.value );

	}

	getDisplayValue( value ){

		return String( value ?? '' );

	}

	focus(){

		if( this.#isEditing ){

			this.nodes.textarea?.focus();

		} else {

			this.activateEditing( { reason: 'programmatic' } );

		}

	}

	clear(){

		this.validation?.destroy?.();

		let { textarea } = this.nodes;

		if( this.isEditing() && textarea ){

			this.setValue( '' );

			textarea.value = '';

			this.adjustHeight();

			textarea.focus();

			EventHandlers.emit( this.container, 'input-editing', { control: this } );

		} else {

			let oldValue = this.value;

			this.setDataValue( '', true );

			if( oldValue !== '' ){

				core.queueMacrotask( () => {

					let detail = { control: this, name: this.prop.name, reason: 'clear', finalValue: '', displayValue: '', initialValue: '' };

					EventHandlers.emit( this.container, 'data-changed', detail );

				});

			}

		}

	}

	disconnect(){

		this.validation?.destroy();

		super.disconnect?.();

	}

	fork( custom = {} ){

		let shadow = Object.create( this );

		shadow.ctr = shadow;

		Object.assign( shadow, custom );

		return shadow;

	}

	switchOpts( newOpts, withDependencies, applyCallbacks = [] ){

		let dataValue = structuredClone( this.dataValue );

		applyCallbacks.push( () => {

			this.setDataValue( dataValue, false );

		});

		super.switchOpts( newOpts, withDependencies, applyCallbacks );

	}

	isModified(){

		return String( this.value ?? '' ) !== String( this.#initialValue ?? '' );

	}

	isEditing(){

		return this.#isEditing;

	}

	normalizeValue( value ){

		if( [ undefined, null, '' ].includes( value ) ) return '';

		return String( value );

	}

	validate( value = this.value ){

		return true;

	}

	async checkValidity( detail = {} ){

		let result = this.validate( this.value );

		let isValid = result === true;

		let message = typeof result === 'string' ? result : 'Некорректное значение';

		let isStopped = false;

		let emitDetail = {

			control: this,

			value: this.value,

			reason: detail.reason,

			isValid,

			message,

			preventStandard: ( msg ) => {

				isValid = false;

				isStopped = true;

				if( msg ){

					message = msg;

				}

			},

			forceValid: () => {

				if( isStopped ) return;

				isValid = true;

			}

		};

		await EventHandlers.emitAwait( this.nodes.fieldGroup, 'input-validate', emitDetail );

		if( !isValid || isStopped ){

			this.validation ??= new TextareaValidation( this );

			this.validation.show( message );

			this.nodes.textarea?.focus();

			return false;

		}

		this.validation?.destroy();

		return true;

	}

}


bobber.controls.register( 'bobber.textarea', Textarea );


console.log( '[ Textarea:: Инициализация модуля ]' );

export { Textarea };


/* Описание, Примеры, Examples

	=============================================================================
	СПЕЦИФИКАЦИЯ КОНТРОЛА ( bobber.textarea )
	=============================================================================
	Многострочный текстовый контрол, наследуемый от BaseControl.
	В режиме покоя рендерит <label> с сохранением переносов строк (pre-wrap),
	при активации монтирует <textarea> с автоподстройкой высоты под содержимое.
	Обычный Enter переносит строку; Ctrl+Enter (или Cmd+Enter) фиксирует ввод,
	Escape отменяет изменения и возвращает исходное значение.


	ОСНОВНЫЕ СВОЙСТВА PROP:
	- name: string						-> Имя контрола
	- type: 'bobber.textarea'			-> Тип контрола (регистрируется строго без алиаса 'textarea')
	- title: string						-> Заголовок в легенде
	- pathData: string					-> Путь к данным в opts (по умолчанию prop.name)
	- rows: number						-> Начальная минимальная высота в строках ( по умолчанию 1 )
	- maxRows: number					-> Максимальная высота в строках до появления скролла (по умолчанию null)
	- autoResize: boolean				-> Автоматически подгонять высоту под текст при вводе (по умолчанию true)
	- resize: string					-> Режим ручного ресайза CSS ('vertical' | 'none' | 'both', по умолчанию 'vertical')
	- maxLength: number					-> Максимальное количество символов
	- buttons: { clear: boolean }		-> Кнопка очистки справа вверху поля
	- readOnly: boolean					-> Режим только чтения
	- layout: string					-> Раскладка легенды ('stacked' | 'inline' | 'adaptive', по умолчанию 'stacked')
	- showLegend: boolean				-> Отображать легенду (по умолчанию Boolean( prop?.title ))
	- placeholder: string				-> Подсказка при пустом значении


	ПРИМЕР КОНФИГУРАЦИИ:
	description: {
		name: 'description',
		type: 'bobber.textarea',
		title: 'Описание задачи',
		pathData: 'data.description',
		rows: 3,
		maxRows: 8,
		buttons: { clear: true },
		placeholder: 'Введите подробное описание...'
	}

*/

