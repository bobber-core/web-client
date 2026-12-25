// import { SwitchableControl } from '/lib/bobber/control/switchableControl/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { CompositeControl } from '/lib/bobber/control/atoms/compositeControl/index.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


let scopeNameClass = 'SwitchableControl';

class SwitchableControl extends CompositeControl {

	nodes = {
		legend: null,
		body: null,
		fieldGroup: null,
		skeleton: null
	};

	#isMounted = false;

	#headlessDisplayValue = '';
	
	#headlessDisplayIcon = '';

	constructor( prop, opts, parent ){

		prop.atomic = false;
		prop.layout ??= 'stacked';
		prop.childrenLayout ??= 'inline';
		prop.switchStyle ??= 'checkbox';

		super( prop, opts, parent );

		if( 'path_switch' in prop ) prop.pathSwitch ??= prop.path_switch;
		if( 'path_control' in prop ) prop.pathControl ??= prop.path_control;

		this.#isMounted = true;

	}

	getChildrenConfig(){

		let { prop } = this;

		let basePath = prop.pathData !== undefined ? prop.pathData : prop.name;
		let resolveChildPath = ( rawPath, fallbackKey ) => {

			if( rawPath === undefined ){

				return basePath ? `${basePath}.${fallbackKey}` : fallbackKey;

			}

			if( !rawPath ) return basePath || fallbackKey;

			if( basePath && !/^(data|enums|rootData)\b/.test( rawPath ) && !rawPath.startsWith( `${basePath}.` ) ){

				return `${basePath}.${rawPath}`;

			}

			return rawPath;

		};

		let pathSwitch = resolveChildPath( prop.pathSwitch, 'enabled' );
		let pathControl = resolveChildPath( prop.pathControl, 'value' );


		let switchConfig = core.isObject( prop.switch ) ? prop.switch : {};
		let targetConfig = core.isObject( prop.control ) ? prop.control : {};

		let switchItem = {
			name: 'enabled',
			type: 'bobber.booleanSwitch',
			style: prop.switchStyle,
			showLegend: false,
			layout: 'inline',
			pathData: pathSwitch,
			...switchConfig
		};

		if( 'defaultEnabled' in prop ) switchItem.defaultValue ??= prop.defaultEnabled;
		if( prop.iconOn !== undefined ) switchItem.iconOn ??= prop.iconOn;
		if( prop.iconOff !== undefined ) switchItem.iconOff ??= prop.iconOff;
		if( prop.titleOn !== undefined ) switchItem.titleOn ??= prop.titleOn;
		if( prop.titleOff !== undefined ) switchItem.titleOff ??= prop.titleOff;

		let controlItem = {
			name: 'value',
			type: prop.controlType ?? 'bobber.input',
			showLegend: false,
			layout: 'stacked',
			pathData: pathControl,
			...( prop.placeholder !== undefined && { placeholder: prop.placeholder } ),
			...( prop.buttons !== undefined && { buttons: prop.buttons } ),
			...( prop.entityList && { entityList: prop.entityList } ),
			...( prop.pathEntityList && { pathEntityList: prop.pathEntityList } ),
			...( prop.sourceProvider && { sourceProvider: prop.sourceProvider } ),
			...targetConfig
		};

		if( prop.readOnly ){

			switchItem.readOnly = true;
			controlItem.readOnly = true;

		}

		let items = {
			enabled: switchItem,
			value: controlItem
		};

		let imap = [ 'enabled', 'value' ];

		return { items, imap };

	}

	buildContainerNodes(){

		if( this.container ) return this.container;

		let { prop, nodes } = this;
		let { title, showLegend, readOnly, className, layout, childrenLayout } = prop;

		let container = this.container = controlCore.buildControlContainer( prop, 'div', this );

		container.classList.add( 'is-composite', 'is-live-composite' );

		if( className ) container.classList.add( ...className.trim().split( /\s+/ ) );
		if( layout ) container.setAttribute( 'data-layout', layout );
		if( readOnly ) container.setAttribute( 'readonly', '' );
		if( childrenLayout ) container.dataset.childrenLayout = childrenLayout;

		if( showLegend && title ){

			let legendNode = nodes.legend = controlCore.buildControlArea( 'legend', 'div' );
			let labelNode = document.createElement( 'label' );
			labelNode.textContent = `${title}:`;
			legendNode.append( labelNode );
			container.append( legendNode );

		}

		let bodyNode = nodes.body = controlCore.buildControlArea( 'body', 'div' );
		let fieldGroupNode = nodes.fieldGroup = controlCore.buildControlArea( 'field-group', 'div' );

		bodyNode.append( fieldGroupNode );
		container.append( bodyNode );

		this.renderChildren();

		return container;

	}
	
	renderChildren(){

		let { items, imap } = this.getChildrenConfig();

		this.displayItems( items, this.opts, imap, this.nodes.fieldGroup );

		this.controlsList.forEach( child => {

			child.getFocusRoot = () => this.getFocusRoot();

		});

		this.syncTargetAvailability();

	}

	async warmup(){

		this.initModifiers();

		if( !this.controlsList?.length ){

			await this.withHeadlessChildren( children => {

				let switchCtrl = children.find( c => c.prop?.name === 'enabled' );
				let targetCtrl = children.find( c => c.prop?.name === 'value' );

				let targetText = targetCtrl?.displayValue ?? '';

				this.#headlessDisplayIcon = switchCtrl?.displayIcon ?? '';

				this.#headlessDisplayValue = targetText !== '' && targetText !== null && targetText !== undefined
					? String( targetText )
					: ( switchCtrl?.displayValue ?? '' );

			});

		} else {

			await Promise.all(
				this.controlsList.map( child => child?.wait?.controlReady?.getWhenReady?.() )
			);

			this.syncTargetAvailability();

		}

		this.wait.controlReady.doneOne();

		await this.wait.controlReady.getWhenReady();

	}



	subscribeEventHandlers(){

		let { prop, container } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		handlers.control( `${prop.name}`, 'data-changed', ( el, ctx ) => {

			let detail = ctx.originalEvent?.detail ?? {};
			let childControl = detail.control;

			if( !childControl || childControl === this ) return;
			if( !childControl.closestControl?.( this ) ) return;

			ctx.stop();

			if( childControl === this.switchControl ){

				this.syncTargetAvailability();

			}

			EventHandlers.emit( this.container, 'data-changed', {
				control: this,
				name: prop.name,
				reason: detail.reason ?? 'childChange',
				child: childControl,
				enabled: this.enabled,
				value: this.targetValue,
				finalValue: childControl === this.switchControl ? this.enabled : this.targetValue,
				displayValue: this.displayValue
			});


		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'focusin', ( el, ctx ) => {

			if( !this.container?.contains( ctx.originalEvent?.target ) ) return;

			this.container.classList.add( 'focus' );

		}, this, scopeNameClass );

		handlers.control( `${prop.name}`, 'focusout', ( el, ctx ) => {

			if( el !== this.container ) return;

			let { relatedTarget } = ctx.originalEvent;
			if( relatedTarget && this.container.contains( relatedTarget ) ) return;

			this.container.classList.remove( 'focus' );

		}, this, scopeNameClass );

		handlers.area( 'field', 'pointerdown', ( area, ctx ) => {

			let targetCtrl = this.targetControl;
			if( !targetCtrl?.prop?.readOnly || !targetCtrl.container?.contains( area ) ) return;

			let e = ctx.originalEvent;
			if( e.button !== 0 ) return;

			e.preventDefault();

			if( !this.container?.contains( document.activeElement ) ){

				this.switchControl?.focus?.();

			}

		}, this, scopeNameClass );

	}

	syncTargetAvailability(){

		let switchCtrl = this.switchControl;
		let targetCtrl = this.targetControl;

		if( !switchCtrl || !targetCtrl ) return;

		let isEnabled = Boolean( switchCtrl.value );
		let isTargetLocked = Boolean( this.prop.readOnly ) || !isEnabled;

		this.container?.classList.toggle( 'is-disabled-target', !isEnabled );

		targetCtrl.prop.readOnly = isTargetLocked;

		if( targetCtrl.container ){

			if( isTargetLocked ){

				targetCtrl.container.setAttribute( 'readonly', '' );
				targetCtrl.nodes?.field?.removeAttribute( 'tabindex' );

			} else {

				targetCtrl.container.removeAttribute( 'readonly' );

				if( !targetCtrl.isEditing?.() ){

					targetCtrl.nodes?.field?.setAttribute( 'tabindex', '0' );

				}

			}

		}

		if( isTargetLocked && targetCtrl.isEditing?.() ){

			targetCtrl.deactivateEditing?.( { reason: 'disabled' } );

		}

	}


	activateEditing( detail = {} ){

		if( this.prop.readOnly ) return;

		let targetCtrl = this.targetControl;
		let switchCtrl = this.switchControl;

		let e = detail?.originalEvent;

		if( detail?.reason === 'click' && e && typeof e.clientX === 'number' && typeof e.clientY === 'number' ){

			let hitElement = document.elementFromPoint( e.clientX, e.clientY );
			let hitControlNode = hitElement?.closest?.( '[data-control]' );

			if( hitControlNode === switchCtrl?.container ){

				switchCtrl?.focus?.();
				return;

			}

		}

		if( this.enabled && targetCtrl && !targetCtrl.prop?.readOnly ){

			if( targetCtrl.activateEditing ){

				targetCtrl.activateEditing( detail );

			} else {

				targetCtrl.focus?.();

			}

		} else {

			switchCtrl?.focus?.();

		}

	}

	deactivateEditing(){

		if( this.targetControl?.isEditing?.() ){

			this.targetControl.deactivateEditing( { reason: 'programmatic' } );

		}

		this.container?.classList.remove( 'focus' );

	}

	isEditing(){

		if( !this.#isMounted ) return false;

		return Boolean( this.targetControl?.isEditing?.() || this.container?.contains( document.activeElement ) );

	}

	get switchControl(){

		return this.getChild( 'enabled' );

	}

	get targetControl(){

		return this.getChild( 'value' );

	}

	get enabled(){

		return Boolean( this.switchControl?.value );

	}

	get targetValue(){

		return this.targetControl?.value ?? this.targetControl?.dataValue;

	}

	get displayIcon(){

		if( !this.controlsList?.length ){

			return this.#headlessDisplayIcon;

		}

		return this.switchControl?.displayIcon ?? '';

	}

	get displayValue(){

		if( !this.controlsList?.length ){

			return this.#headlessDisplayValue;

		}

		let targetText = this.targetControl?.displayValue ?? '';

		if( targetText !== '' && targetText !== null && targetText !== undefined ){

			return String( targetText );

		}

		return this.switchControl?.displayValue ?? '';

	}


	syncDisplayValue(){

		this.switchControl?.syncDisplayValue?.();
		this.targetControl?.syncDisplayValue?.();
		this.syncTargetAvailability();

	}

	focus(){

		if( this.enabled && !this.targetControl?.prop?.readOnly ){

			this.targetControl?.focus?.();

		} else {

			this.switchControl?.focus?.();

		}

	}

	async clear(){

		if( this.prop.readOnly ) return;

		await this.targetControl?.clear?.();
		await this.switchControl?.clear?.();
		this.syncTargetAvailability();

	}

	async switchOpts( newOpts, withDependencies, applyCallbacks = [] ){

		await Promise.all(
			( this.controlsList ?? [] ).map( c => c.switchOpts?.( newOpts, withDependencies, applyCallbacks ) )
		);

		this.opts = newOpts;

		applyCallbacks.push( () => {

			this.syncDisplayValue();

		});

		BaseControl.prototype.switchOpts.call( this, newOpts, withDependencies, applyCallbacks );

	}

}



bobber.controls.register( 'bobber.switchableControl', SwitchableControl );

console.log( '[ SwitchableControl:: Инициализация модуля ]' );

export { SwitchableControl };


/* Описание, Примеры, Examples

	=============================================================================
	СПЕЦИФИКАЦИЯ КОНТРОЛА ( bobber.switchableControl )
	=============================================================================
	Составной всегда активный контрол (на базе CompositeControl), объединяющий
	булевый переключатель (`bobber.booleanSwitch`) и произвольный второй контрол
	(`bobber.input`, `bobber.refInput`, `bobber.dateInput` и др.).

	ОСОБЕННОСТИ:
	- Всегда активен: переключатель работает в один клик без входа в режим редактирования.
	- При выключенном переключателе (`false`) второй контрол автоматически переводится
	  в режим `readOnly` и визуально приглушается.
	- Хранит два независимых значения в `opts`: по умолчанию в `${pathData}.enabled`
	  и `${pathData}.value`, либо по явным путям `pathSwitch` и `pathControl`.


	ОСНОВНЫЕ СВОЙСТВА PROP:
	- name: string						-> Имя контрола
	- type: 'bobber.switchableControl'	-> Тип контрола
	- title: string						-> Заголовок в легенде
	- pathData: string					-> Базовый путь объекта в opts (по умолчанию prop.name)
	- pathSwitch: string				-> Явный путь для булева значения (по умолчанию `${pathData}.enabled`)
	- pathControl: string				-> Явный путь для значения второго контрола (по умолчанию `${pathData}.value`)
	- switchStyle: string				-> Вид переключателя: 'checkbox' (по умолчанию) | 'switch' | 'toggle'
	- defaultEnabled: boolean			-> Начальное состояние переключателя при отсутствии в opts (по умолчанию false)
	- switch: Object					-> Дополнительные свойства для дочернего `bobber.booleanSwitch`
	- controlType: string				-> Тип второго контрола (по умолчанию 'bobber.input')
	- control: Object					-> Полный или частичный конфиг второго контрола (`type`, `format`, `entityList`, `buttons` и др.)
	- placeholder: string				-> Плейсхолдер второго контрола
	- layout: string					-> Раскладка легенды/тела: 'stacked' (по умолчанию) | 'inline' | 'adaptive'
	- readOnly: boolean					-> Полная блокировка всего композита


	ПРИМЕР 1 ( Вложенный объект { enabled, value } ):
	customTitle: {
		name: 'customTitle',
		type: 'bobber.switchableControl',
		title: 'Отображение колонки',
		pathData: 'data.customTitle',
		placeholder: 'Заголовок колонки'
	}


	ПРИМЕР 2 ( Тумблер switch + выбор даты и плоские пути в opts ):
	deadline: {
		name: 'deadline',
		type: 'bobber.switchableControl',
		title: 'Контрольный срок',
		switchStyle: 'switch',
		pathSwitch: 'data.hasDeadline',
		pathControl: 'data.deadlineDate',
		control: {
			type: 'bobber.dateInput',
			format: 'date',
			placeholder: 'Выберите дату'
		}
	}

*/

	
