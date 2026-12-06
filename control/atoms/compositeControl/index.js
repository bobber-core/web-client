// import { CompositeControl } from '/lib/bobber/control/atoms/compositeControl/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { ControlContextIsolator } from '/lib/bobber/control/controlContextIsolator.js';

import { Tooltip } from '/lib/bobber/control/tooltip/index.js';

import { sanitizerHtml } from '/lib/bobber/utils/sanitizerHtml.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'CompositeControl';

class CompositeControl extends BaseControl {

	nodes = {
		body: null,
		fieldGroup: null,
		field: null,
		label: null,
		skeleton: null
	};

	isolator = null;

	validationTooltip = null;

	#isEditing = false;

	#isDirty = false;

	#cachedDisplayValue = '';

	#lastPointerDownEvent = null;

	constructor( prop, opts, parent ){

		super( prop, opts, parent );

		this.wait.controlReady.incOne();

		prop.layout ??= 'stacked';
		prop.readOnly ??= false;
		prop.showLegend ??= Boolean( prop?.title );
		prop.atomic ??= true;

		controlCore.registerTwilightProp( 'instanceControl', prop, this );

	}

	getChildrenConfig(){

		return {
			items: this.prop.items ?? {},
			imap: this.prop.imap ?? Object.keys( this.prop.items ?? {} )
		};

	}

	// Единый хелпер для операций с детьми без отрисовки в DOM (прогрев, вычисление displayValue, clear, switchOpts)
	async withHeadlessChildren( callback ){

		let { items, imap } = this.getChildrenConfig();

		let children = [];

		try {

			await Promise.all(

				imap.map( async key => {

					let item = items[ key ];

					if( !item?.type ) return;

					await bobber.controls.importPromise( item.type );

					let ControlClass = bobber.controls.get( item.type );

					if( !ControlClass ) return;

					let child = new ControlClass( item, this.opts, this );

					children.push( child );

					await child.warmup?.();

				})

			);

			// Сохраняем порядок согласно imap
			let ordered = imap
				.map( key => children.find( c => c.prop?.name === items[ key ]?.name ) )
				.filter( Boolean );

			return await callback( ordered );

		} finally {

			children.forEach( c => c?.disconnect?.() );

		}

	}

	async warmup(){

		this.initModifiers();

		await this.withHeadlessChildren( children => {

			this.#cachedDisplayValue = this.formatChildrenDisplayValue( children );
			this.syncDisplayValue();

		});

		this.wait.controlReady.doneOne();
		await this.wait.controlReady.getWhenReady();

	}

	buildContainerNodes(){

		if( this.container ) return this.container;

		let { prop, nodes } = this;
		let { title, showLegend, readOnly, className, layout, orientation, icon, buttons = {} } = prop;

		let container = this.container = controlCore.buildControlContainer( prop, 'div', this );

		container.classList.add( 'is-composite' );

		if( className ) container.classList.add( className );
		if( layout ) container.setAttribute( 'data-layout', layout );
		if( readOnly ) container.setAttribute( 'readonly', '' );
		if( orientation ) container.dataset.orientation = orientation;

		if( showLegend ){

			let legendNode = controlCore.buildControlArea( 'legend', 'div' );
			legendNode.innerHTML = `<label>${title}:</label>`;
			container.append( legendNode );

		}

		let bodyNode = nodes.body = controlCore.buildControlArea( 'body', 'div' );
		let fieldGroupNode = nodes.fieldGroup = controlCore.buildControlArea( 'field-group', 'div' );

		if( icon ) fieldGroupNode.prepend( controlCore.buildControlButton( { icon } ) );

		this.renderViewMode();

		if( 'clear' in buttons && !readOnly ){

			fieldGroupNode.append( controlCore.buildControlButton( { role: 'clear', text: '✖' }, this ) );

		}

		bodyNode.append( fieldGroupNode );
		container.append( bodyNode );

		return container;

	}

	renderViewMode(){

		let { prop, nodes } = this;
		let { fieldGroup } = nodes;

		this.destroyChildren();

		let fieldNode = nodes.field = controlCore.buildControlArea( 'field', 'div', this );

		if( !prop.readOnly ){

			fieldNode.setAttribute( 'tabindex', '0' );

		}

		let labelNode = nodes.label = document.createElement( 'label' );
		labelNode.textContent = this.displayValue;

		if( prop.placeholder ){

			labelNode.dataset.placeholder = prop.placeholder;

		}

		fieldNode.append( labelNode );

		let clearBtn = fieldGroup.querySelector( ':scope > button[data-role="clear"]' );

		if( clearBtn ){

			fieldGroup.insertBefore( fieldNode, clearBtn );

		} else {

			fieldGroup.append( fieldNode );

		}

	}

	renderChildren(){

		let { items, imap } = this.getChildrenConfig();

		if( this.prop.readOnly ){

			for( let item of Object.values( items ) ){

				item.readOnly ??= true;

			}

		}

		this.displayItems( items, this.opts, imap, this.nodes.fieldGroup );

		if( this.prop.atomic ){

			this.initIsolator();

		}

	}

	destroyChildren(){

		if( core.isFilled( this.controlsList ) ){

			this.controlsList.forEach( c => c?.disconnect?.() );
			this.controlsList = [];

		}

		this.isolator = null;
		this.#isDirty = false;

		let { fieldGroup } = this.nodes;

		if( fieldGroup ){

			[ ...fieldGroup.children ].forEach( child => {

				if( child.matches( 'button' ) ) return;
				child.remove();

			});

		}

		this.toggleSkeletonState( false );

		this.nodes.field = null;
		this.nodes.label = null;

	}

	getContainer(){

		let container = this.buildContainerNodes();

		this.subscribeEventHandlers();

		this.wait.runTrack( 'controlBusy', () => this.warmup() );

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
			this.nodes.skeleton?.remove?.();
			this.nodes.skeleton = null;

		}

	}

	initIsolator(){

		this.isolator = new ControlContextIsolator( this.controlsList, this.opts );
		this.#isDirty = false;

	}

	getChild( name ){

		return this.controlsList?.find( c => c.prop?.name === name ) ?? null;

	}

	getEditableChildren(){

		return ( this.controlsList ?? [] ).filter( c => !c.prop?.readOnly );

	}


	subscribeEventHandlers(){

		let { prop, container } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		handlers.button( 'clear', 'click', ( button, ctx ) => {

			if( bobber.elementInstances.get( button ) !== this ) return;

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
				if( !this.nodes.fieldGroup?.contains( document.activeElement ) ) return;

				let pointerEvent = this.#lastPointerDownEvent;
				this.#lastPointerDownEvent = null;

				let reason = pointerEvent ? 'click' : 'focus';

				this.activateEditing( { reason, originalEvent: pointerEvent } );

			};

			let relatedControlContainer = ctx.originalEvent?.relatedTarget?.closest?.( '[data-control]' );
			let relatedControl = bobber.nodeContexter.get( relatedControlContainer );

			if( relatedControl?.wait?.controlLosesFocus ){

				queueMicrotask( () => {

					relatedControl.wait.controlLosesFocus.callWhenReady( processFocus );

				});

			} else {

				queueMicrotask( processFocus );

			}

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'data-changed', ( el, ctx ) => {

			let childControl = ctx.originalEvent?.detail?.control;

			if( !childControl || childControl === this ) return;
			if( !childControl.closestControl?.( this ) ) return;

			ctx.stop();

			this.handleChildDataChanged( childControl, ctx.originalEvent.detail );

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'input-before-deactivate', ( el, ctx ) => {

			let { control: childControl, reason, preventStandard } = ctx.originalEvent?.detail ?? {};

			if( !childControl || childControl === this ) return;
			if( !childControl.closestControl?.( this ) ) return;

			// Если ребёнок хочет закрыться по Enter или выбору из списка ( а не по уходу фокуса и не по Escape ),
			// не даём ему снести свой <input>, пока композит сам не переведёт фокус дальше
			if( this.#isEditing && reason !== 'outFocus' && reason !== 'pressEscape' ){

				preventStandard?.();

				ctx.stop();

				core.queueMacrotask( () => {

					if( !this.#isEditing ) return;
					
					// Переводим фокус на следующий/незаполненный контрол или коммитим
					this.advanceFocusFromChild( childControl, reason );

				});

			}

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'input-deactivate-editing', ( el, ctx ) => {

			let { control: childControl, reason } = ctx.originalEvent?.detail ?? {};

			if( !childControl || childControl === this ) return;

			if( !childControl.closestControl?.( this ) ) return;

			if( reason === 'pressEscape' ){

				this.rollback( 'pressEscape' );

			}

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'focusout', ( el, ctx ) => {

			if( el !== this.container ) return;
			if( !this.#isEditing ) return;

			let { relatedTarget } = ctx.originalEvent;

			if( relatedTarget && container.contains( relatedTarget ) ) return;

			let leavingControlNode = ctx.originalEvent.target?.closest?.( '[data-control]' );
			let leavingControl = bobber.nodeContexter.get( leavingControlNode );

			let finishFocusOut = () => {

				core.queueMacrotask( async () => {

					if( !this.#isEditing ) return;
					if( container.contains( document.activeElement ) ) return;

					if( this.prop.atomic && this.#isDirty ){

						await this.tryCommit( 'outFocus' );

					} else {

						this.deactivateEditing( { reason: 'outFocus' } );

					}

				}, 30 );

			};

			if( leavingControl?.wait?.controlLosesFocus ){

				queueMicrotask( () => {

					leavingControl.wait.controlLosesFocus.callWhenReady( finishFocusOut );

				});

			} else {

				finishFocusOut();

			}

		}, this, scopeNameClass );

	}

	activateEditing( detail = {} ){

		if( this.#isEditing || this.prop.readOnly ) return;

		this.#isEditing = true;
		this.clearValidationError();

		let { container, nodes } = this;
		let { fieldGroup } = nodes;

		fieldGroup.setAttribute( 'tabindex', '0' );
		fieldGroup.focus();

		nodes.field?.remove();
		nodes.field = null;
		nodes.label = null;

		let outerClearBtn = fieldGroup.querySelector( ':scope > button[data-role="clear"]' );
		if( outerClearBtn ) outerClearBtn.hidden = true;

		container.classList.add( 'focus' );

		this.renderChildren();

		let targetChild = this.resolveInitialFocusChild( detail );

		core.queueMacrotask( async () => {

			await targetChild?.wait?.controlReady?.getWhenReady?.();

			if( !this.#isEditing ) return;

			fieldGroup.removeAttribute( 'tabindex' );

			if( targetChild && !targetChild.isEditing?.() && targetChild.activateEditing ){

				targetChild.activateEditing( {
					reason: detail.reason ?? 'focus',
					originalEvent: detail.originalEvent
				});

			} else {

				targetChild?.focus?.();

			}

		});

	}

	deactivateEditing( detail = {} ){

		if( !this.#isEditing ) return;

		this.#isEditing = false;

		let { container, nodes } = this;
		let { fieldGroup } = nodes;

		container.classList.remove( 'focus' );

		let outerClearBtn = fieldGroup?.querySelector( ':scope > button[data-role="clear"]' );
		if( outerClearBtn ) outerClearBtn.hidden = false;

		this.renderViewMode();

	}

	isChildEmpty( child ){

		let val = child?.value ?? child?.dataValue;
		return val === '' || val === null || val === undefined;

	}

	handleChildDataChanged( childControl, detail ){

		this.#isDirty = true;
		this.clearValidationError();

		this.onChildChanged?.( childControl, detail );

	}

	advanceFocusFromChild( childControl, reason ){

		let editable = this.getEditableChildren();
		let currentIndex = editable.indexOf( childControl );

		if( currentIndex === -1 ){

			this.tryCommit( reason );
			return;

		}

		let focusChild = ( target ) => {

			if( !target.isEditing?.() && target.activateEditing ){

				target.activateEditing( { reason: 'focus' } );

			} else {

				target.focus?.();

			}

		};

		// 1. Ищем первый незаполненный контрол СЛЕВА (до текущего)
		let firstEmptyBefore = editable
			.slice( 0, currentIndex )
			.find( c => this.isChildEmpty( c ) );

		if( firstEmptyBefore ){

			focusChild( firstEmptyBefore );
			return;

		}

		// 2. Слева всё заполнено — идём на следующий контрол
		let nextChild = editable[ currentIndex + 1 ];

		if( nextChild ){

			focusChild( nextChild );
			return;

		}

		// 3. Это был последний контрол и слева всё заполнено — завершаем и коммитим
		this.tryCommit( reason );

	}

	resolveInitialFocusChild( detail ){

		let editable = this.getEditableChildren();
		if( !editable.length ) return null;

		let e = detail?.originalEvent;

		if( detail?.reason === 'click' && e && typeof e.clientX === 'number' && typeof e.clientY === 'number' ){

			let hitElement = document.elementFromPoint( e.clientX, e.clientY );
			let hitControlNode = hitElement?.closest?.( '[data-control]' );

			if( hitControlNode && hitControlNode !== this.container ){

				let hitControl = bobber.nodeContexter.get( hitControlNode );

				if( hitControl && editable.includes( hitControl ) ){

					return hitControl;

				}

			}

		}

		return editable.find( c => this.isChildEmpty( c ) ) ?? editable[ 0 ];

	}

	async validateComposite(){

		return true;

	}

	async tryCommit( reason = 'programmatic' ){

		if( !this.prop.atomic ){

			this.#cachedDisplayValue = this.formatChildrenDisplayValue( this.controlsList );
			this.deactivateEditing( { reason } );
			return true;

		}

		let result = await this.validateComposite();
		let isValid = result === true;

		if( !isValid ){

			let message = typeof result === 'string' ? result : 'Заполните все связанные поля';

			this.showValidationError( message );

			if( reason === 'pressEnter' ){

				this.focusFirstEmptyOrInvalid();

			}

			return false;

		}

		this.clearValidationError();
		this.isolator?.commit();
		this.#cachedDisplayValue = this.formatChildrenDisplayValue( this.controlsList );
		this.#isDirty = false;

		this.deactivateEditing( { reason } );

		EventHandlers.emit( this.container, 'data-changed', {
			control: this,
			name: this.prop.name,
			reason
		});

		return true;

	}

	rollback( reason = 'rollback', errorMessage = null ){

		this.#isDirty = false;
		this.deactivateEditing( { reason } );

		if( errorMessage ){

			this.showValidationError( errorMessage );

		} else {

			this.clearValidationError();

		}

	}

	async clear(){

		this.clearValidationError();

		let hadValue = Boolean( this.#cachedDisplayValue );

		if( this.#isEditing && core.isFilled( this.controlsList ) ){

			this.controlsList.forEach( c => c.clear?.() );
			this.#isDirty = true;

		} else {

			await this.withHeadlessChildren( children => {

				children.forEach( c => c.clear?.() );

			});

			this.#cachedDisplayValue = '';
			this.syncDisplayValue();

			if( hadValue ){

				EventHandlers.emit( this.container, 'data-changed', {
					control: this,
					name: this.prop.name,
					reason: 'clear'
				});

			}

		}

	}

	showValidationError( message ){

		this.container?.classList.add( 'is-invalid' );
		this.validationTooltip?.close?.( 'programmatic' );

		if( message && this.nodes.fieldGroup ){

			this.validationTooltip = Tooltip.show({
				id: `tooltip-invalid-${this.prop.name}`,
				placement: 'bottom',
				className: 'is-error',
				backdropLocked: false
			}, {
				open: ( e ) => {
					e.tooltip.displayHTML( `<div data-area="message">${sanitizerHtml( message )}</div>` );
				},
				close: () => {
					this.validationTooltip = null;
				}
			}, this.nodes.fieldGroup );

		}

	}

	clearValidationError(){

		this.container?.classList.remove( 'is-invalid' );
		this.validationTooltip?.close?.( 'programmatic' );
		this.validationTooltip = null;

	}

	focus(){

		if( this.#isEditing ){

			let editable = this.getEditableChildren();
			editable[ 0 ]?.focus?.();

		} else {

			this.activateEditing( { reason: 'programmatic' } );

		}

	}

	focusFirstEmptyOrInvalid(){

		let editable = this.getEditableChildren();
		let emptyChild = editable.find( c => this.isChildEmpty( c ) );

		( emptyChild ?? editable[ 0 ] )?.focus?.();

	}

	formatChildrenDisplayValue( children = this.controlsList ){

		return ( children ?? [] )
			.map( c => c.displayValue )
			.filter( val => val !== '' && val !== null && val !== undefined )
			.join( ' ' );

	}

	get displayValue(){

		if( this.#isEditing && core.isFilled( this.controlsList ) ){

			return this.formatChildrenDisplayValue( this.controlsList );

		}

		return this.#cachedDisplayValue;

	}

	syncDisplayValue(){

		if( this.nodes.label ){

			this.nodes.label.textContent = this.displayValue;

		}

		this.controlsList?.forEach( c => c.syncDisplayValue?.() );

	}

	switchOpts( newOpts, withDependencies, applyCallbacks = [] ){

		this.opts = newOpts;

		if( this.#isEditing && this.prop.atomic && this.isolator ){

			this.initIsolator();

		} else {

			this.withHeadlessChildren( children => {

				this.#cachedDisplayValue = this.formatChildrenDisplayValue( children );
				this.syncDisplayValue();

			});

		}

		applyCallbacks.push( () => {

			this.syncDisplayValue();

		});

		super.switchOpts( newOpts, withDependencies, applyCallbacks );

	}

	isEditing(){

		return this.#isEditing;

	}

	disconnect(){

		this.clearValidationError();
		this.destroyChildren();
		super.disconnect();

	}

}

bobber.controls.register( 'bobber.compositeControl', CompositeControl );


console.log( '[ CompositeControl:: Инициализация модуля ]' );

export { CompositeControl };



/*
Бро, продолжаем рефакторинг библиотеки bobber.js по принципу полной развязки базового контрола и модификаторов: контрол не должен знать о внутренней логике подключённых модификаторов (кроме автоподключения в attachAutoModifiers по шорткат-свойствам prop).

Задача: вычистить из базового контрола `DateInput` (/lib/bobber/control/dateInput/index.js) всю логику работы с относительными датами и пресетами, перенеся её полностью в модификатор `DateRelativePresetsModifier` (/lib/bobber/control/dateInput/modifiers/dateRelativePresets/index.js) через декорирование/переопределение методов инстанса контрола при подключении модификатора.

Что нужно сделать:
1. В `DateInput` оставить только штатную работу с датами/временем по `FORMAT_CONFIG` (без проверок `isRelativeToken`, `parseRelativeToken`, `getRelativePreset` и свойства `relativePresetTokens`).
2. В `DateRelativePresetsModifier` при подключении оборачивать нужные методы `control` (`getDisplayValue`, `normalizeValue`, `validate`, `getResolvedValue`, фильтрацию ввода) и предоставить чистый метод модификатора для расширения допустимых токенов (чтобы `DateRange` обращался к модификатору `dateRelativePresets`, а не мутировал поле на самом контроле).
3. Если `presets` у `DateInput` выключен (`false` / не задан) — контрол вообще не содержит кода и проверок для относительных токенов.

Запроси актуальные исходники `dateInput/index.js`, `dateRelativePresets/index.js`, `dateRange/index.js`, `input/index.js` и одного из эталонных модификаторов (например `inputMultipleValues` или `inputDropList`) для сверки паттерна декорирования методов в bobber, и погнали!
*/

/*

Бро, продолжаем разработку библиотеки UI-контролов bobber.js (нативный ES-модульный JS без фреймворков, EventHandlers со всплытием событий, WaitGate, ControlContextIsolator).

Мы уже спроектировали и отладили базовый атом составных контролов `CompositeControl` (`/lib/bobber/control/atoms/compositeControl/index.js`) и первый прикладной контрол `QuantityUnit` (`bobber.quantityUnit`), включая:
- единый `<label>` в режиме покоя и прогрев дочерних контролов без DOM через `warmup()` + `withHeadlessChildren()`;
- транзакционность через `ControlContextIsolator` (фиксация в `opts` только при валидности, удержание режима редактирования при ошибке, откат по `Escape`);
- перехват `input-before-deactivate` с `preventStandard()` для управления фокусом между детьми и прицельный клик через `document.elementFromPoint`.

-- 2026-12-05 -> так же добавили композит `DateRange` (`bobber.dateRange`), работа проверена

Следующая задача: проектируем и пилим следующие прикладные контролы на базе `CompositeControl` — `DependentControl` (`bobber.dependentControl`) и `FilterRule` (`bobber.filterRule`).

Напиши, какие актуальные файлы тебе сейчас закинуть для контекста (и с какого контрола стартуем), и погнали!
*/