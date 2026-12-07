
// import { Input } from '/lib/bobber/control/input/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { Tooltip } from '/lib/bobber/control/tooltip/index.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { sanitizerHtml } from '/lib/bobber/utils/sanitizerHtml.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';





"use strict";


class InputValidation {

	tooltip = null;

	constructor( hub ){

		this.hub = hub; // Ссылка на инстанс Input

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

		hub.validation = null; // <-- Хелпер сам подчищает ссылку на себя у хаба

		this.hub = null;

	}

}



let scopeNameClass = 'Input';

class Input extends BaseControl{

	nodes = {
		body: null,
		fieldGroup: null,
		skeleton: null,
		input: null,
		label: null,
		field: null
    };

	validation = null; // <-- Создаётся лениво только при ошибке

	#isEditing = false;

	#initialValue = null;

	#value = null;

	#lastPointerDownEvent = null; // ++ 2026-11-25 <-- Сохраняем событие клика для каретки


    constructor( prop, opts, parent ){

		super( prop, opts, parent );

		this.wait.controlReady.incOne();

		{ // Совместимость с fjsControls

			if( 'path_data' in prop ) prop[ 'pathData' ] ??= prop.path_data;

			if( 'title_location' in prop ) prop[ 'titleLocation' ] ??= prop.title_location;

			if( 'titleLocation' in prop ){

				if( prop.titleLocation == 'top' ) prop[ 'layout' ] = 'stacked';

				if( prop.titleLocation == 'leftl' ) prop[ 'layout' ] = 'adaptive';

			}

			if( 'valuesList' in prop ) prop[ 'multiple' ] = prop.valuesList;


		}

        prop[ 'buttons' ] ??= {};
		prop[ 'controlType' ] ??= 'text'; // text, number
		prop[ 'inputMode' ] ??= undefined; // text, decimal, numeric, none и др. // ++ 2026-12-07 При добавлении клавиатуры на мобилке
        prop[ 'autocomplete' ] ??= 'off';
		prop[ 'layout' ] ??= 'stacked'; // inline ( легенда слева ), stacked ( легенда сверху ), adaptive ( на мобиле сверху, на десктопе слева )
		prop[ 'readOnly' ] ??= false;
		prop[ 'showLegend' ] ??= Boolean( prop?.title ); // Отображать легенду
		prop[ 'multiple' ] ??= false; // Одно / Несколько значений. multiple - сохранять значения в opts в виде списка
		prop[ 'pathData' ] ??= prop.name;

		controlCore.registerTwilightProp( 'instanceControl', prop, this );

		this.attachAutoModifiers();

	}

	attachAutoModifiers(){

        let { prop } = this;

		let configs = [];

		prop.modifiers ??= [];


		let replaceConfigModifier = ( config ) => {

			core.forEachReverse( prop.modifiers, ( s, index ) => {

				if( `${config.name}` === `${s.name}` ){

					prop.modifiers.splice( index, 1 );

				}

			});

			configs.push( config );

		};


		{ // inputSelectionFromList

			let config = null;

			let modifier = {
				name: 'inputSelectionFromList',
				path: "/lib/bobber/control/input/",
				showUponActivation: prop.showUponActivation ?? undefined,
				restrictValuesToList: prop.restrictValuesToList ?? false,
				showNotFoundMessage: prop.showNotFoundMessage ?? undefined
			};

			let strategy = {
				path: "/lib/bobber/control/input/"
			};

			let entityStrategy = {
				dataAs: prop.dataAs ?? prop.titleInList ?? 'title',
				valueInList: prop.valueInList ?? undefined,
				titleInList: prop.titleInList ?? undefined,
				searchFields: prop.searchFields ?? undefined,
				pageSize: prop.pageSize ?? undefined,
			};

			if( 'sourceProvider' in prop ){

				config = {
					...modifier,
					sourceProvider: {
						...strategy,
						...prop.sourceProvider
					}
				}

			} else 

			if( 'pathEntityList' in prop ){

				config = {
					...modifier,
					sourceProvider:{
						name: 'entityListByPathData',
						...strategy,
						...entityStrategy,
						pathData: prop.pathEntityList
					}

				};

			} else

			if( 'pathValueList' in prop ){

				config = {
					...modifier,
					sourceProvider: {
						name: 'valueListByPathData',
						...strategy,
						pathData: prop.pathValueList
					}
				};

			} else

			if( 'entityList' in prop ){

				config = {
					...modifier,
					sourceProvider: {
						name: 'entityListByConfig',
						...strategy,
						...entityStrategy,
						list: prop.entityList,
					}
				};

			} else

			if( 'valueList' in prop ){

				config = {
					...modifier,
					sourceProvider: {
						name: 'valueListByConfig',
						...strategy,
						list: prop.valueList
					}
				};
				
			}


			if( config ) replaceConfigModifier( config );

		}

		{ // inputMultipleValues

			if( prop.multiple ){

				let config = {
					name: 'inputMultipleValues',
					path: "/lib/bobber/control/input/",
					uniqueValue: prop.uniqueValue ?? true,
					layout: prop.layoutMultiple ?? "chips"
				};

				replaceConfigModifier( config );

			}

		}


		prop.modifiers.unshift( ...configs );

	}


	buildContainerNodes(){

		//console.log( [ 'buildContainerNodes' ] );

		if( this.container) return this.container;

        let { prop, nodes } = this;

		let { name, title, showLegend, readOnly, placeholder, className, layout, icon, buttons } = prop;


		// container //

        let container = this.container = controlCore.buildControlContainer( prop, 'div', this );


		if( className ) container.classList.add( className );

		if( layout) container.setAttribute( 'data-layout', layout );

		if( readOnly ) container.setAttribute( 'readonly', '' );


        // title //

		if( showLegend ){

			let legendNode = controlCore.buildControlArea( 'legend', 'div' );

            legendNode.innerHTML = `<label>${title}:</label>`;

			container.append( legendNode );

		}


        // control body //

        let bodyNode = nodes.body = controlCore.buildControlArea( 'body', 'div' );

		// field group //

        let fieldGroupNode = nodes.fieldGroup = controlCore.buildControlArea( 'field-group', 'div' );

		if( icon ) fieldGroupNode.prepend( controlCore.buildControlButton( { icon } ) );


		// field //

        let fieldNode = nodes.field = controlCore.buildControlArea( 'field', 'div', this );

		if( !readOnly ) fieldNode.setAttribute( 'tabindex', '0' ); // ++ 2026-11-25 <-- Чтобы focusin срабатывал по клику и по Tab

		if( prop.controlType == "number" ) fieldNode.dataset.type = prop.controlType;

		// label //

		let labelNode = nodes.label = document.createElement( 'label' );

		labelNode.textContent = this.displayValue;

		if( prop.placeholder ) labelNode.dataset.placeholder = prop.placeholder;


		fieldNode.append( labelNode );

		fieldGroupNode.append( fieldNode );


		if( 'clear'  in buttons ) fieldGroupNode.append( controlCore.buildControlButton( { role: 'clear', text: "✖" }, this ) );

		if( buttons?.keyboard && !readOnly ){

			let keyboardBtn = nodes.keyboardBtn = controlCore.buildControlButton( { icon: 'bi-keyboard', role: 'keyboard' }, this );

			fieldGroupNode.append( keyboardBtn );

		}


        bodyNode.append( fieldGroupNode );

        container.append( bodyNode );


		return container;

	}

	buildInputNode( e ){

		//console.log( [ 'buildInputNode' ] );

		let { container, prop, nodes } = this;

		let input = nodes.input = document.createElement( 'input' );

		input.setAttribute( 'tabindex', "-1" );

		
		// У некоторых типов нет возможности восстановить позицию курсора, для них временно устанавливаем текстовый формат
		let restrictedTypes = [ 'number', 'email', 'url', 'date', 'time' ];

		let isRestrictedType = restrictedTypes.includes( prop.controlType );

		input.type = isRestrictedType ? 'text' : prop.controlType;


		input.autocomplete = prop.autocomplete;


		if( prop.inputMode ) input.inputMode = prop.inputMode; // ++ 2026-12-07 При добавлении клавиатуры на мобилке

		if( prop.placeholder ) input.placeholder = prop.placeholder;



		let canTrackCaret = [ 'text', 'search', 'password', 'tel' ].includes( input?.type );

		let targetOffset = null;

		if( canTrackCaret ){ // По возможности определяем положение каретки, чтобы поставить курсор на место клика

			if( e && e.clientX && e.clientY ){

				if( document.caretPositionFromPoint ){

					let range = document.caretPositionFromPoint( e.clientX, e.clientY );

					targetOffset = range?.offset;

				}

				else if( document.caretRangeFromPoint ){ // Фолбэк для старых Хромов/Сафари

					let range = document.caretRangeFromPoint( e.clientX, e.clientY );

					targetOffset = range?.startOffset;

				}

			}

		}


		nodes.field.append( input );


		core.queueMacrotask( () => {

			if( targetOffset !== null ){

				input?.setSelectionRange?.( targetOffset, targetOffset );

			}

			if ( isRestrictedType ) input.type = prop.controlType;


			input?.focus?.(); // Нужно вызвать отложено иначе браузер сразу сбросит фокус

			if(	targetOffset === 0 && input ){

				input.scrollLeft = 0; // При фокусе браузер ставит скрол в конец

			}

		});


		container.removeAttribute( 'tabindex' );

		container.classList.add( 'focus' );

		return input;

	}

    getContainer(){

		let container = this.buildContainerNodes();


		this.#initialValue = this.dataValue;

		this.#value = this.dataValue;


        this.subscribeEventHandlers();

		this.initModifiers();
		
		// <<-+ 2026-11-20
		//this.removePendingReady();
		this.wait.controlReady.doneOne();
		// -+>> 2026-11-20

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

		let { prop, opts, nodes, container } = this;

		let { fieldGroup, label } = this.nodes;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );


		handlers.button( 'keyboard', 'pointerdown', ( button, ctx ) => {

			if( bobber.elementInstances.get( button ) !== this ) return;

			ctx.originalEvent.preventDefault(); // <- Не даём браузеру увести фокус из инпута при тапе на кнопку

		}, this, scopeNameClass );

		handlers.button( 'keyboard', 'click', ( button, ctx ) => {

			if( bobber.elementInstances.get( button ) !== this ) return;

			this.showVirtualKeyboard();

		}, this, scopeNameClass );

		handlers.button( 'clear', 'click', ( button, ctx ) => {

			if( bobber.elementInstances.get( button ) !== this ) return;

			this.clear();

			//console.log( [ 'button.click.clear' ] );

        }, this, scopeNameClass );

		handlers.area( 'field', 'pointerdown', ( area, ctx ) => {

			if( bobber.elementInstances.get( area ) !== this ) return;

			let e = ctx.originalEvent;

			if( prop.readOnly || this.#isEditing ) return;

			if( e.button !== 0 ) return;

			//console.log( [ 'handlers.area.pointerdown.field' ] );

			// <<--++ 2026-11-25
			//this.activateEditing( { reason: 'click', originalEvent: e } );
			this.#lastPointerDownEvent = e; // Просто запоминаем клик — фокус и focusin браузер запустит следом сам
			// --++>> 2026-11-25 

        }, this, scopeNameClass );

		handlers.area( 'field', 'focusin', ( area, ctx ) => {

			if( bobber.elementInstances.get( area ) !== this ) return;

			if( prop.readOnly || this.#isEditing ) return;

			// <<--++ 2026-11-25
			//this.activateEditing( { reason: 'focus' } );


			let processFocus = () => {

				if( this.#isEditing ) return;

				if( !this.nodes.fieldGroup.contains( document.activeElement ) ) return;


				let pointerEvent = this.#lastPointerDownEvent;

				this.#lastPointerDownEvent = null;

				/* 2026-11-27 - Перенёс выше
				if( this.#isEditing ) return;

				if( !this.nodes.fieldGroup.contains( document.activeElement ) ) return;
				*/

				// Если клик был по кнопке ( например, clear или calendar ), не считаем это кликом по тексту
				let reason = pointerEvent ? 'click' : 'focus';

				this.activateEditing( { reason, originalEvent: pointerEvent } );

			};


			let relatedControlContainer = ctx.originalEvent?.relatedTarget?.closest( '[data-control]' );

			let relatedControl = bobber.nodeContexter.get( relatedControlContainer );

			// Джентльменское соглашение: если у прошлого контрола есть гейт focusOut — ждём его!

			if( relatedControl?.wait?.controlLosesFocus ){

				// Если гейт свободен (isReady === true), callWhenReady сработает синхронно или в микротаске.
				// Но лучше дать микротаск, чтобы control-focusout прошлого контрола точно успел сделать incOne()!

				queueMicrotask( () => {

					relatedControl.wait.controlLosesFocus.callWhenReady( processFocus );

				});

			} else {

				// Ждём микротаск: если предыдущий контрол невалиден, он заберёт фокус обратно прямо сейчас
				queueMicrotask( processFocus );

			}

			//console.log( [ `handlers.area.focusin.field` ], { area, ctx } );

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'focusout', ( container, ctx ) => {

			if( container !== this?.container ) return;

			if( ctx.isStopped ) return;

			let { relatedTarget } = ctx.originalEvent;

			// Если фокус переходит на другой элемент внутри этого же контрола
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

			let { input } = this.nodes;

			if( input ) input.value = inputValue;

			this.#initialValue = initialValue;

			// console.log( [ `[Input] input-activate-editing.${prop.name}` ], { container, ctx } );

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'input-deactivate-editing_____', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this ) return;

			this.validation?.destroy(); // <-- Убиваем инстанс валидации и чистим память


			//console.log( [ `control.input-deactivate-editing.${scopeNameClass}` ], { container, ctx } );

			let { reason } = ctx.originalEvent.detail;


			let { nodes } = this;

			let { fieldGroup, field, input } = nodes;


			this.syncDataValue( reason ); // Фиксируем изменения в данные ( если они были )


			if( !prop.readOnly ){

				field.setAttribute( 'tabindex', '0' );
				//field.focus();

			}

			fieldGroup.removeAttribute( 'tabindex' );


			this.#isEditing = false; // ++ 2026-11-27 Перенёс из низа, до удаления инпута

			bobber.abortController.abort( input ); // Убиваем все подписки инпута

			input?.remove?.();

			nodes.input = null;


			nodes.label.textContent = this.displayValue;

			if( nodes.keyboardBtn ) nodes.keyboardBtn.hidden = false;
			
			container.classList.remove( 'focus' );

			//this.#isEditing = false; // -- 2026-11-27 Перенёс выше


        }, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'input-deactivate-editing', async ( container, ctx ) => {

			if( ctx.originalEvent.detail.control !== this ) return;

			this.validation?.destroy(); // <-- Убиваем инстанс валидации и чистим память

			let { reason } = ctx.originalEvent.detail;

			// Фаза 1: Инпут сам фиксирует проверенные данные в opts (даже если выход из режима редактирования потом отменят!)
			this.syncDataValue( reason );

			// Точка перехвата перед уничтожением <input> и возвратом к <label>
			let standardProcessing = true;

			let beforeDetail = {
				...ctx.originalEvent.detail,
				preventStandard: () => { standardProcessing = false; }
			};

			await EventHandlers.emitAwait( this.nodes.fieldGroup, 'input-before-deactivate', beforeDetail );

			if( !standardProcessing ){

				// Остаёмся в режиме редактирования: обновляем опорное значение и синхронизируем вид инпута
				this.#initialValue = this.dataValue;

				this.syncDisplayValue();

				return;

			}

			// Фаза 2: Штатное сворачивание в режим просмотра (<label>)
			let { nodes } = this;
			let { fieldGroup, field, input } = nodes;

			if( !prop.readOnly ){

				field.setAttribute( 'tabindex', '0' );

			}

			fieldGroup.removeAttribute( 'tabindex' );

			this.#isEditing = false;

			bobber.abortController.abort( input ); // Убиваем все подписки инпута

			input?.remove?.();

			nodes.input = null;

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


			// console.log( [ `[Input] control.data-changing.${prop.name}` ], { control, ctx } );

        }, this, scopeNameClass );

    }


	activateEditing( detail ){

		//console.log( [ 'activateEditing' ] );

		this.#isEditing = true;

		let { nodes, container, prop } = this;

		let { fieldGroup } = nodes;

		nodes.fieldGroup.setAttribute( 'tabindex', '0' );
		nodes.fieldGroup.focus();
		nodes.field.removeAttribute( 'tabindex' ); // ++ 2026-11-25

		let input = this.buildInputNode( detail?.originalEvent );

		let { signal } = bobber.abortController.registerNode( input );

		input.addEventListener( 'input', e => {

			this.#value = input.value;

			this.validation?.destroy(); // <-- Как только юзер начал править ввод — убиваем ошибку и тултип

			EventHandlers.emit( input, 'input-editing', { control: this, originalEvent: e } );

		}, { signal } );

		input.addEventListener( 'keydown', e => {

			if( e.key === 'Enter' ){

				e.stopPropagation();

				this.deactivateEditing( { reason: 'pressEnter' } );

			} else

			if( e.key === 'Escape' ){

				e.stopPropagation();

				this.#value = this.#initialValue;

				this.deactivateEditing( { reason: 'pressEscape' } );

			} else

			if( [ 'ArrowUp', 'ArrowDown' ].includes( e.key ) ){

				e.preventDefault(); // Чтобы каретка в инпуте не прыгала в начало/конец

				let trend = (e.key === 'ArrowDown') ? 1 : -1;

				EventHandlers.emit( input, 'input-navigate', { control: this, trend: trend, originalEvent: e } );				

			} else

			if( e.key === 'Tab' ){

				// Табуляцию элементов нужно будет делать свою

				e.stopPropagation();

				e.preventDefault();

			}

		}, { signal } );


		let inputValue = this.displayValue;

		let initialValue = this.#initialValue;

		EventHandlers.emit( fieldGroup, 'input-activate-editing', { ...detail, control: this, inputValue, initialValue } );

	}

	async deactivateEditing( detail ){

		// detail -> { reason } -> reason: outFocus, pressEnter, pressEscape,

		let { reason } = detail ?? {};

		// По Escape разрешаем выход без валидации; в остальных случаях (Enter и т.д.) проверяем
		if( reason !== 'pressEscape' && reason !== 'outFocus' ){

			let isValid = await this.checkValidity( detail );

			if( !isValid ) return;

		}

		EventHandlers.emit( this.nodes.fieldGroup, 'input-deactivate-editing', { ...detail, control: this } );

	}


	setDataValue( value, syncDisplay = false ){ // Установка значения в opts и обновление отображения при необходимости

		// console.log( '[ Input: setDataValue ]', { value } );

		valueByPath.set( this.opts, this.prop.pathData, value );

		this.setValue( value, syncDisplay );

	}

	setValue( value, syncDisplay = false  ){ // Установка текущего значения в контрол

		// console.log( '[ Input: setValue ]', { value, syncDisplay } );

		this.#value = value;

		if( syncDisplay ){

			this.syncDisplayValue();

		}

	}

	syncDataValue( reason ){ // Обновление значения в данных opts

		if( !this.isModified() ) return;


		let finalValue = this.normalizeValue( this.value );


		let { name } = this.prop;

		let initialValue = finalValue;

		let displayValue = this.getDisplayValue( finalValue );

		let detail = { control: this, name, reason, finalValue, displayValue, initialValue };

		EventHandlers.emit( this.container, 'data-changing', detail );


		// console.log( '[ Input: syncDataValue ] ', detail );


	}

	syncDisplayValue(){

		// console.log( '[ Input: syncDisplayValue ] ', { displayValue: this.displayValue } );

		let { label, input } = this.nodes;

		if( label ) label.textContent = this.displayValue;

		if( input ) input.value = this.displayValue;

	}


    get dataValue(){ // dataValue — это значение зафиксированное в opts

		//console.log( '[ Input: get dataValue() ] ' );

		return valueByPath.get( this.opts, this.prop.pathData, '' );

    }

	get value(){ // value — текущее значение редактируемое в контроле

		// <<+- 2026-10-29
		return core.isNil( this.#value ) ? this.dataValue : this.#value;
		//if( this.isEditing() ) return this.#value;
		//return this.dataValue;
		// +->> 2026-10-29 

	}

	get displayValue(){ // displayValue — это значение выводиться в input или label, является прелставлением значения контрола

		return this.getDisplayValue( this.value );

	}

	getDisplayValue( value ){

		return String( value ?? '' );

	}


    focus(){

		// console.log( '[ focus ] ' );

		if( this.#isEditing ){

			this.nodes.input?.focus();

		} else {

			this.activateEditing( { reason: 'programmatic' } );

		}

    }

	clear(){

		// console.log( '[ clear ] ' );

		this.validation?.destroy?.();

		let { input } = this.nodes;

		if( this.isEditing() && input ){

			this.setValue( '' );

			input.value = '';

			input.focus();

			EventHandlers.emit( this.container, 'input-editing', { control: this } );

		} else {

			// Программная очистка вне режима редактирования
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

	fork( custom = {} ){ // Изолированная копия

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

	normalizeValue( value ){ // приводит значение к правильному типу

		let finalValue = value;

		if ( [ undefined, null, '' ].includes( finalValue ) ) return '';

		if( this.prop.controlType === 'number' ){

			if ( typeof finalValue === 'string' ) {

				finalValue = finalValue.replace( ',', '.' ).trim();

			}

			if( finalValue !== '' && !isNaN( finalValue ) ) {

				return Number( finalValue );

			}

			return '';

		}

		else { // Для всех остальных приводим к строке

			return String( finalValue );

		}

	}


	showVirtualKeyboard(){

		let { input, fieldGroup, keyboardBtn } = this.nodes;

		if( !input || !fieldGroup ) return;

		// Включаем экранную клавиатуру в соответствии с типом контрола
		input.inputMode = this.prop.controlType === 'number' ? 'decimal' : 'text';

		// Передергиваем фокус строго ВНУТРИ fieldGroup (который внутри this.container),
		// чтобы focusout не вышел наружу и не триггернул закрытие или коммит в CompositeControl
		fieldGroup.setAttribute( 'tabindex', '0' );
		fieldGroup.focus();

		// Синхронно возвращаем фокус в input в рамках пользовательского клика (важно для iOS Safari)
		input.focus();
		fieldGroup.removeAttribute( 'tabindex' );

		if( keyboardBtn ) keyboardBtn.hidden = true;

		// Подскролливаем контрол в центр видимой области над поднявшейся клавиатурой
		core.queueMacrotask( () => {

			this.container?.scrollIntoView?.( { behavior: 'smooth', block: 'center' } );

		}, 150 );

	}

	validate( value = this.value ){

		// Переопределяется в наследниках ( возвращает true или строку с ошибкой / false )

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

			// Ленивое создание при первой ошибке
			this.validation ??= new InputValidation( this );

			this.validation.show( message );

			// <<-+ 2026-11-27 Наводил порядок с асинхронной валидацией при добавлении wait.controlLosesFocus
			//queueMicrotask( () => this.nodes.input?.focus() );
			this.nodes.input?.focus();
			// -+>> 2026-11-27

			return false;

		}

		this.validation?.destroy();


		return true;

	}

}


bobber.controls.register( 'bobber.input', Input );
bobber.controls.register( 'input', Input );


//console.log( '[ Input::Регистрация событий в EventHandlers ]' );

bobber.eventHandlerTypes.register( "input-editing", e => { // Ввод символов в поле input

	let { currentTarget, target } = e;

	let element = target.closest( '[data-control]' );

	let elem, name, type = "input-editing";


	if( element.matches( '[data-control]' ) ){

		elem = 'control';

		name = element?.dataset?.control;

	} 

	if( !name ) return;


	let command = `${elem}:${type}[${name}]`;

	return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

});

bobber.eventHandlerTypes.register( "input-activate-editing", e => { // Начало редактирования инпута

	let { currentTarget, target } = e;

	let element = target.closest( '[data-control]' );

	let elem, name, type = "input-activate-editing";


	if( element.matches( '[data-control]' ) ){

		elem = 'control';

		name = element?.dataset?.control;

	} 

	if( !name ) return;


	let command = `${elem}:${type}[${name}]`;

	return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

});

bobber.eventHandlerTypes.register( "input-deactivate-editing", async e => { // Конец редактирования инпута (всплывает до родительских контролов)

	let { currentTarget, target } = e;

	let selector = '[data-control]';

	let element = target.closest( selector );

	while( element && currentTarget.contains( element ) ){

		let state = await process( element );

		if( state?.isStopped ) break;

		element = element.parentElement?.closest( selector );

	}

	async function process( element ){

		let elem, name, type = 'input-deactivate-editing';

		if( element.matches( '[data-control]' ) ){

			elem = 'control';
			name = element?.dataset?.control;

		}

		if( !name ) return;

		let command = `${elem}:${type}[${name}]`;

		return await EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

	}

});

bobber.eventHandlerTypes.register( "input-before-deactivate", async e => { // Перед уничтожением input и выходом из редактирования ( всплывает по родителям )

	let { currentTarget, target } = e;

	let selector = '[data-control]';

	let element = target.closest( selector );

	while( element && currentTarget.contains( element ) ){

		let state = await process( element );

		if( state?.isStopped ) break;

		element = element.parentElement?.closest( selector );

	}

	async function process( element ){

		let elem, name, type = 'input-before-deactivate';

		if( element.matches( '[data-control]' ) ){

			elem = 'control';
			name = element?.dataset?.control;

		}

		if( !name ) return;

		let command = `${elem}:${type}[${name}]`;

		return await EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

	}

});

bobber.eventHandlerTypes.register( "input-navigate", e => { // Нажатие клавишь ВВЕРХ / ВНИЗ в инпуте

	let { currentTarget, target } = e;

	let element = target.closest( '[data-control]' );

	let elem, name, type = "input-navigate";

	if( element.matches( '[data-control]' ) ){

		elem = 'control';

		name = element?.dataset?.control;

	} 

	if( !name ) return;

	let command = `${elem}:${type}[${name}]`;

	return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

});

bobber.eventHandlerTypes.register( "input-validate", e => { // Валидация значения перед фиксацией

	let { currentTarget, target } = e;

	let element = target.closest( '[data-control]' );

	if( !element ) return;

	let command = `control:input-validate[${element.dataset.control}]`;

	return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

});

bobber.eventHandlerTypes.register( "control-focusout", e => { // Потеря фокуса контролом

	let { currentTarget, target } = e;

	let element = target.closest( '[data-control]' );

	let elem, name, type = "control-focusout";


	if( element.matches( '[data-control]' ) ){

		elem = 'control';

		name = element?.dataset?.control;

	} 

	if( !name ) return;


	let command = `${elem}:${type}[${name}]`;

	return EventHandlers.triggerNodeHandlers( currentTarget, command, element, e );

});


console.log( '[ Input:: Инициализация модуля ]' );

export { Input };


/* Описание, Примеры, Examples

	=============================================================================
	ВАРИАНТ A: Свободный ввод или текстовое автозаполнение ( Используем bobber.input )
	Значение в стейт сохраняется как обычная СТРОКА/ЧИСЛО.
	При использовании автозаполнения с объектами в данные запишется свойство valueInList
	=============================================================================


	// Простой инпут с значением строка или число
	input:{
		name: "input",
		type: "bobber.input",						-> Тип контрола. Идентификатор контрола в фабреке bobber.controls
		title: "Простой инпут",						-> Заголово выводится в легенду
		controlType: 'text',						-> Тип значения. варианты: text, number. default - text
		icon: "bi-person-fill",						-> Иконка, вывадиться слева в самом начале
		buttons: { clear: true, keyboard: false },	-> Кнопки контрола: clear (очистка), keyboard (ручной вызов клавиатуры при inputMode: 'none')
		inputMode: undefined,						-> Режим виртуальной клавиатуры на мобильных: text, decimal, numeric, none и др.
		showLegend: true,							-> Выводить или нет легенду. default - Boolean( prop?.title )
		readOnly: false,							-> Только просмотр, запрет редакирования
		layout: 'stacked',							-> Варианты: inline, stacked, adaptive. default - stacked
		pathData: 'data.input',						-> Путь к данным в стейте. default - prop.name
		placeholder: 'Введите значение'				-> Подсказка ввода
	},

	// Автозаполнение из списка { массив объектов }
	selectionObjectListInput:{
		name: "selectionObjectListInput",
		type: "bobber.input",
		title: "Инпут со списком выбора",
		buttons: { clear: true },
		readOnly: false,
		layout: 'stacked',
		pathData: 'data.selectionObjectListInput',
		placeholder: 'Введите значение или выберите из списка',
		modifiers: [
			{
				name: 'inputSelectionFromList',
				path: "/lib/bobber/control/input/",
				showUponActivation: true,			-> Открывать лист выбора при активации. default - true
				showNotFoundMessage: false,			-> Если в списке по строке ненайдёт совпадений выведет сообщение в списке. default - config.restrictValuesToList
				restrictValuesToList: false,		-> Выбор значений только из списка ( Да / Нет ). default - false
				sourceProvider: {
					type: 'entityListByPathData',
					dataAs: 'title',				-> Какое свойство будет подставлено в данные после выбора. default - Значение из: valueInList
					valueInList: 'id',				-> default - id
					titleInList: 'title',			-> default - title
					searchFields: 'title',			-> default - Значение из: titleInList
					pathData: 'enums.daysWeek'
				}
			}
		]
	},

	// Выбор значений только из списка { массив объектов }
	selectionObjectListInput:{
		name: "selectionObjectListInput",
		type: "bobber.input",
		title: "Инпут со списком выбора",
		buttons: { clear: true },
		readOnly: false,
		layout: 'stacked',
		pathData: 'data.selectionObjectListInput',
		placeholder: 'Введите значение или выберите из списка',
		modifiers: [
			{
				name: 'inputSelectionFromList',
				path: "/lib/bobber/control/input/",
				showUponActivation: true,
				showNotFoundMessage: false,
				restrictValuesToList: true,
				sourceProvider: {
					name: 'entityListByPathData',
					path: "/lib/bobber/control/input/",
					dataAs: 'title',
					valueInList: 'id',
					titleInList: 'title',
					searchFields: 'title',
					pathData: 'enums.daysWeek'
				}
			}
		]
	},

	
	// Автозаполнение из списка { массив значений }
	selectionValueListInput:{
		name: "selectionValueListInput",
		type: "bobber.input",
		title: "Простой инпут",
		buttons: { clear: true },
		readOnly: false,
		layout: 'stacked',
		pathData: 'data.selectionValueListInput',
		placeholder: 'Введите значение простого импута',
		modifiers: [
			{
				name: 'inputSelectionFromList',
				path: "/lib/bobber/control/input/",
				sourceProvider: {
					name: 'valueListByPathData',
					path: "/lib/bobber/control/input/",
					pathData: 'enums.daysWeekArr'
				}
			}
		]
	},


	// Автозаполнение из списка в конфиге { массив объектов }
	genderInput: {
		name: "genderInput",
		type: "bobber.input",
		title: "Пол",
		layout: 'stacked',
		pathData: 'data.gender',
		modifiers: [
			{
				name: 'inputSelectionFromList',
				path: "/lib/bobber/control/input/",
				sourceProvider: {
					name: 'entityListByConfig',
					path: "/lib/bobber/control/input/",
					dataAs: 'title',
					list: [
						{ id: 'm', title: 'Мужской' },
						{ id: 'f', title: 'Женский' }
					]
				}
			}
		]
	},

	// Автозаполнение из списка в конфиге { массив значений }
	genderInput: {
		name: "genderInput",
		type: "bobber.input",
		title: "Пол",
		layout: 'stacked',
		pathData: 'data.gender',
		modifiers: [
			{
				name: 'inputSelectionFromList',
				path: "/lib/bobber/control/input/",
				sourceProvider: {
					name: 'valueListByConfig',
					path: "/lib/bobber/control/input/",
					list: [ 'Мужской', 'Женский' ]
				}
			}
		]
	},


	// СОКРАЩЕННЫЙ ВАРИАНТ: Использование конфигурационных свойств ( Shortcut properties )

	// Автозаполнение из списка в конфиге { массив значений }
	genderInput:{
		name: "genderInput",
		type: "bobber.input",
		title: "Пол",
		buttons: { clear: true },
		pathData: 'data.gender',
		placeholder: 'Укажите пол',
		valueList: [ 'Мужской', 'Женский' ]				-> Включает режим выбора из списка. Автоматически подключит inputSelectionFromList с sourceProvider:valueListByConfig. Список будет передан в свойство провайдера: list
		showUponActivation: true,						-> Прокидывается в авто-модификатор как свойство: showUponActivation. default: [ как в полном конфиге ]
		restrictValuesToList: true,						-> Прокидывается в авто-модификатор как свойство: restrictValuesToList. default: false
		showNotFoundMessage: true,						-> Прокидывается в авто-модификатор как свойство: showNotFoundMessage. default: [ как в полном конфиге ]
 	},

	// Автозаполнение из списка в конфиге { массив объектов }
	genderInput: {
		name: "genderInput",
		type: "bobber.input",
		title: "Пол",
		layout: 'stacked',
		pathData: 'data.gender',
		entityList:[									-> Включает режим выбора из списка. Автоматически подключит inputSelectionFromList с sourceProvider:entityListByConfig. Список будет передан в свойство провайдера: list
			{ id: 'm', title: 'Мужской' },
			{ id: 'f', title: 'Женский' }
		],
		dataAs: 'title'									-> Прокидывается в авто-модификатор как свойство sourceProvider: dataAs. default: [ Для bobber.input - titleInList ?? 'title' ] [ Для bobber.refInput - valueInList ?? 'id' ]
	},

	// Выбор значений только из списка { массив объектов }
	selectionObjectListInput:{
		name: "selectionObjectListInput",
		type: "bobber.input",
		title: "Инпут со списком выбора",
		buttons: { clear: true },
		readOnly: false,
		layout: 'stacked',
		pathData: 'data.selectionObjectListInput',
		placeholder: 'Введите значение или выберите из списка',

		pathEntityList: 'enums.daysWeek',			-> Включает режим выбора из списка. Автоматически подключит inputSelectionFromList с sourceProvider:entityListByPathData. Путь будет передан в свойство провайдера: pathData
		valueInList: 'id',							-> Прокидывается в авто-модификатор как свойство sourceProvider: valueInList. default: [ как в полном конфиге ]
		titleInList: 'title',						-> Прокидывается в авто-модификатор как свойство sourceProvider: titleInList. default: [ как в полном конфиге ]
		searchFields: 'title'						-> Прокидывается в авто-модификатор как свойство sourceProvider: searchFields. default: [ как в полном конфиге ]

	},

	// Автозаполнение из списка { массив значений }
	selectionValueListInput:{
		name: "selectionValueListInput",
		type: "bobber.input",
		title: "Простой инпут",
		buttons: { clear: true },
		readOnly: false,
		layout: 'stacked',
		pathData: 'data.selectionValueListInput',
		placeholder: 'Введите значение простого импута',
		
		pathValueList: 'enums.daysWeekArr'			-> Включает режим выбора из списка. Автоматически подключит inputSelectionFromList с sourceProvider:valueListByPathData. Путь будет передан в свойство провайдера: pathData

	}

	=============================================================================
	ВАРИАНТ Б: Строгий выбор ССЫЛОЧНЫХ данных по ID (Используем bobber.refInput)
	Модификатор зашит внутри. В данные ВСЕГДА сохраняется valueInList выбранного объекта.
	=============================================================================

	// Выбор значений только из списка { массив объектов в конфиге }
	// В этом контроле модификатор inputSelectionFromList вшит внутри,
	// задаётся только конфиг провайдера. Контрол предназначен для выбора ссылочных данных
	genderRefInput: {
		name: "genderRefInput",
		type: "bobber.refInput",			-> используем refInput для связей и справочников!
		title: "Пол ( ссылка )",
		layout: 'stacked',
		pathData: 'data.genderRef',			-> в данные записывается свойство valueInList из конфига провайдера
		sourceProvider: {
			name: 'entityListByConfig',
			path: "/lib/bobber/control/input/",
			list: [
				{ id: 'm', title: 'Мужской' },
				{ id: 'f', title: 'Женский' }
			]
		}
	},

	// СОКРАЩЕННЫЙ ВАРИАНТ: Использование конфигурационных свойств ( Shortcut properties )
	// Для bobber.refInput является обязательным подключение модиикатора inputSelectionFromList

	Модификатор подключиться автоматически при использовании конфигурационных свойств
	entityList, pathEntityList. Поведение свойст будет аналогично свойствам указанным в bobber.input
	за исключением того что для свойство dataAs будет по умолчнию valueInList ?? 'id'

	Так же можно указать полный конфиг sourceProvider
	
	// Например, кастомный провайдер для апи сайта
	sourceProvider: {
		name: 'entityListByBackendApiFjsPhp',
		path: "/lib/bobber/control/input/"			-> Путь к модулю провайдера. Можно не указыать если провайдер лежит в папке контрола bobber.input, этот путь подставиться по умолчанию
		queryUrl: "https://kachalka/choice_data/",
		tableName: 'exercises',
		pageSize: 10
	}

	// ПРО ПУТЬ К МОДУЛЮ ПРОВАЙДЕРА
	В свойстве path: указывается путь до каталога /strategies/sourceProviders/.
	{
		name: 'entityListByBackendApiFjsPhp',
		path: "/lib/bobber/control/input/"
	
		-> Реальный путь скрипта /lib/bobber/control/input/strategies/sourceProviders/entityListByBackendApiFjsPhp.js
		
		// Модуль должден возвращать дефолтный класс провайдера
	
	}


	=============================================================================
	ВАРИАНТ Г: Использование модификатора - множественное значение в стейте
	Модификатор даёт возможность вносить массив значений в стейт
	=============================================================================

	// Ввод списка уникальных значений ( Полный конфиг через модификаторы )
	uniqueList:{
		name: "uniqueList",
		type: "bobber.input",
		title: "Список уникальных элементов",
		buttons: { clear: true },
		pathData: 'data.uniqueList',
		placeholder: 'Введите текстовое значение',
		modifiers: [
			{
				name: 'inputMultipleValues',
				path: "/lib/bobber/control/input/",
				uniqueValue: true,						-> Разрешать или нет повторяющиеся значения в списке. default - true
				layout: "chips"							-> Отвечает за внешний вид списка. Варианты: stacked, chips. default - chips
			}
		]
	},

	// Ввод списка не уникальных элементов ( Полный конфиг через модификаторы )
	duplicateList:{
		name: "duplicateList",
		type: "bobber.input",
		title: "Список не уникальных элементов",
		buttons: { clear: true },
		pathData: 'data.duplicateList',
		placeholder: 'Введите текстовое значение',
		modifiers: [
			{
				name: 'inputMultipleValues',
				path: "/lib/bobber/control/input/",
				uniqueValue: false						-> Позволяет вносить повторяющиеся значения
			}
		]
	},


	// СОКРАЩЕННЫЙ ВАРИАНТ: Использование конфигурационных свойств ( Shortcut properties )
	uniqueList:{
		name: "uniqueList",
		type: "bobber.input",
		title: "Список уникальных элементов",
		buttons: { clear: true },
		pathData: 'data.uniqueList',
		placeholder: 'Введите текстовое значение',
		multiple: true,									-> Включает режим множественного ввода. Автоматически подключит inputMultipleValues или inputMultipleValueRefs
		uniqueValue: true,								-> Прокидывается в авто-модификатор как свойство: uniqueValue. default: { как в полном конфиге }
		layoutMultiple: "stacked"						-> Прокидывается в авто-модификатор как свойство: layout. default: { как в полном конфиге }
	}


*/

