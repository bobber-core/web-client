// import { DependentControl } from '/lib/bobber/control/dependentControl/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import { CompositeControl } from '/lib/bobber/control/atoms/compositeControl/index.js';


"use strict";


let scopeNameClass = 'DependentControl';

class DependentControl extends CompositeControl {

	#activeCaseKey = null;

	constructor( prop, opts, parent ){

		prop.placeholder ??= 'Не указано';
		prop.buttons ??= { clear: true };
		prop.displaySeparator ??= ': ';
		prop.caseKeyField ??= 'name';
		prop.requireSlave ??= true;
		prop.childrenLayout ??= 'adaptive';

		super( prop, opts, parent );

	}

	#resolveChildPath( childPath )
	{

		let basePath = this.prop.pathData;

		if( !basePath || !childPath ) return childPath;
		if( childPath.startsWith( `${basePath}.` ) ) return childPath;

		return `${basePath}.${childPath}`;

	}


	async warmupSlaveCases(){

		let cases = this.prop.slave?.cases ?? {};

		let items = {};

		for( let key of Object.keys( cases ) ){

			items[ key ] = this.buildSlaveProp( key );

		}


		let opts = {};

		let callback = () => {};

		let payload = { parentControl: this };

		await controlCore.withHeadlessControls( items, opts, callback, payload );

	}


	async warmup(){

		await Promise.all([

			super.warmup(),

			this.warmupSlaveCases()

		]);

	}



	buildMasterProp(){

		let { prop } = this;
		let master = prop.master ?? {};

		let masterProp = {
			...master,
			name: master.name ?? 'master',
			type: master.type ?? 'bobber.refInput',
			showLegend: false,
			buttons: master.buttons ?? { clear: false }
		};

		if( masterProp.pathData ){

			masterProp.pathData = this.#resolveChildPath( masterProp.pathData );

		} else if( prop.pathData ){

			masterProp.pathData = `${prop.pathData}.${masterProp.name}`;

		}

		if( prop.readOnly ){

			masterProp.readOnly = true;

		}

		return masterProp;

	}

	resolveCaseKey( masterControl ){

		if( !masterControl ) return '';

		let val = masterControl.value;

		if( core.isEmpty( val ) ) return '';

		let ref = masterControl.valueRef;

		if( core.isObject( ref ) ){

			let field = this.prop.caseKeyField ?? 'name';

			if( core.isFilled( ref[ field ] ) ){

				return String( ref[ field ] );

			}

		}

		return String( val );

	}

	buildSlaveProp( caseKey ){

		let { prop } = this;
		let slaveCfg = prop.slave ?? {};
		let attr = slaveCfg.attr ?? {};
		let cases = slaveCfg.cases ?? {};

		let hasCase = core.isFilled( caseKey ) && Object.hasOwn( cases, caseKey );

		let caseProp = hasCase
			? cases[ caseKey ]
			: ( slaveCfg.default ?? {
				type: 'bobber.input',
				readOnly: true,
				placeholder: prop.placeholderSlave ?? ''
			} );

		let slaveProp = {
			...attr,
			...caseProp,
			name: attr.name ?? caseProp.name ?? 'slave',
			type: caseProp.type ?? attr.type ?? 'bobber.input',
			showLegend: false,
			buttons: caseProp.buttons ?? attr.buttons ?? { clear: false }
		};

		if( slaveProp.pathData ){

			slaveProp.pathData = this.#resolveChildPath( slaveProp.pathData );

		} else if( prop.pathData ){

			slaveProp.pathData = `${prop.pathData}.${slaveProp.name}`;

		}

		if( prop.readOnly ){

			slaveProp.readOnly = true;

		}

		slaveProp.__caseKey = hasCase ? caseKey : '__default__';

		return slaveProp;

	}

	async withHeadlessChildren( callback ){

		let masterProp = this.buildMasterProp();

		let masterItems = { [ masterProp.name ]: masterProp };

		let payload = { parentControl: this };

		let masterCallback = async ( [ master ] ) => {

			if( !master ) return await callback( [] );

			let caseKey = this.resolveCaseKey( master );

			let slaveProp = this.buildSlaveProp( caseKey );

			let slaveItems = { [ slaveProp.name ]: slaveProp };

			let slaveICallback = async ( [ slave ] ) => callback( [ master, slave ].filter( Boolean ) );

			return await controlCore.withHeadlessControls( slaveItems, this.opts, slaveICallback, payload );

		};

		return await controlCore.withHeadlessControls( masterItems, this.opts, masterCallback, payload );

	}

	getChildrenConfig(){

		let masterProp = this.buildMasterProp();
		let slaveProp = this.buildSlaveProp( this.#activeCaseKey ?? '' );

		let items = {
			[ masterProp.name ]: masterProp,
			[ slaveProp.name ]: slaveProp
		};

		let imap = [ masterProp.name, slaveProp.name ];

		return { items, imap };

	}

	getMasterControl(){

		let masterName = this.prop.master?.name ?? 'master';
		return this.getChild( masterName );

	}

	getSlaveControl(){

		let slaveName = this.prop.slave?.attr?.name ?? 'slave';
		return this.getChild( slaveName );

	}

	renderChildren(){

		let masterProp = this.buildMasterProp();
		let masterName = masterProp.name;

		// 1. Сначала монтируем master, чтобы вычислить актуальный caseKey по его значению/справочнику
		this.displayItems( { [ masterName ]: masterProp }, this.opts, [ masterName ], this.nodes.fieldGroup );

		let master = this.getMasterControl();
		let caseKey = this.resolveCaseKey( master );
		this.#activeCaseKey = caseKey;

		// 2. Затем монтируем slave под текущий caseKey
		let slaveProp = this.buildSlaveProp( caseKey );
		let slaveName = slaveProp.name;

		this.displayItems( { [ slaveName ]: slaveProp }, this.opts, [ slaveName ], this.nodes.fieldGroup );

		if( this.prop.atomic ){

			this.controlsList.forEach( child => {

				child.getFocusRoot = () => this.getFocusRoot();

			});

			this.initIsolator();

		}

	}

	async rebuildSlave( caseKey, { resetValue = true } = {} ){

		let oldSlave = this.getSlaveControl();
		let activeOpts = this.isolator?.shOpts ?? this.opts;

		if( resetValue && oldSlave ){

			if( oldSlave.prop?.pathData ){

				valueByPath.set( activeOpts, oldSlave.prop.pathData, '' );

			}

			if( oldSlave.prop?.pathRef ){

				valueByPath.set( activeOpts, oldSlave.prop.pathRef, undefined );

			}

			oldSlave.setDataValue?.( '', false );
			oldSlave.setDataValueRef?.( undefined );

		}

		let nextSlaveProp = this.buildSlaveProp( caseKey );
		this.#activeCaseKey = caseKey;

		if( resetValue ){

			if( nextSlaveProp.pathData ){

				valueByPath.set( activeOpts, nextSlaveProp.pathData, '' );

			}

			if( nextSlaveProp.pathRef ){

				valueByPath.set( activeOpts, nextSlaveProp.pathRef, undefined );

			}

		}

		await bobber.controls.importPromise( nextSlaveProp.type );
		let SlaveClass = bobber.controls.get( nextSlaveProp.type );
		if( !SlaveClass ) return null;

		// Создаём на основном this.opts (чтобы провайдеры видели enums), затем переключаем в изолятор
		let newSlave = new SlaveClass( nextSlaveProp, this.opts, this );

		if( this.prop.atomic ){

			newSlave.getFocusRoot = () => this.getFocusRoot();

		}

		let newNode = newSlave.getContainer();

		if( oldSlave ){

			let idx = this.controlsList.indexOf( oldSlave );
			if( idx !== -1 ) this.controlsList[ idx ] = newSlave;

			oldSlave.container?.replaceWith( newNode );
			oldSlave.disconnect?.();

		} else {

			this.controlsList.push( newSlave );
			this.nodes.fieldGroup?.append( newNode );

		}

		await newSlave.wait?.controlReady?.getWhenReady?.();

		if( this.prop.atomic && this.isolator ){

			newSlave.switchOpts?.( this.isolator.shOpts, true );

		}

		if( resetValue ){

			newSlave.setDataValue?.( '', true );
			newSlave.setDataValueRef?.( undefined );

		}

		return newSlave;

	}



	async onChildChanged( childControl, detail ){

		let master = this.getMasterControl();

		if( childControl !== master ) return;

		let nextCaseKey = this.resolveCaseKey( master );

		if( nextCaseKey !== this.#activeCaseKey ){

			await this.rebuildSlave( nextCaseKey );

		}

	}

	async advanceFocusFromChild( childControl, reason ){

		let master = this.getMasterControl();
		let slave = this.getSlaveControl();

		if( childControl === master ){

			// На случай, если input-before-deactivate пришёл до завершения rebuildSlave
			let nextCaseKey = this.resolveCaseKey( master );

			if( nextCaseKey !== this.#activeCaseKey ){

				slave = await this.rebuildSlave( nextCaseKey );

			}

			if( slave && !slave.prop?.readOnly ){

				if( !slave.isEditing?.() && slave.activateEditing ){

					slave.activateEditing( { reason: 'focus' } );

				} else {

					slave.focus?.();

				}

				return;

			}

			// Если slave отсутствует или readOnly — сразу коммитим
			await this.tryCommit( reason );
			return;

		}

		await super.advanceFocusFromChild( childControl, reason );

	}

	async validateComposite(){

		let master = this.getMasterControl();
		let slave = this.getSlaveControl();

		let masterVal = master?.value;
		let slaveVal = slave?.value;

		let hasMaster = core.isFilled( masterVal );
		let hasSlave = core.isFilled( slaveVal );
		let slaveEditable = Boolean( slave && !slave.prop?.readOnly );

		if( !hasMaster && hasSlave ){

			return this.prop.errorEmptyMaster ?? 'Выберите основное значение';

		}

		if( hasMaster && slaveEditable && this.prop.requireSlave && !hasSlave ){

			return this.prop.errorEmptySlave ?? 'Укажите зависимое значение';

		}

		if( master && !master.validate?.( masterVal ) ){

			return 'Некорректное основное значение';

		}

		if( slaveEditable && !slave.validate?.( slaveVal ) ){

			return 'Некорректное зависимое значение';

		}

		return true;

	}

	formatChildrenDisplayValue( children = this.controlsList ){

		let masterName = this.prop.master?.name ?? 'master';
		let slaveName = this.prop.slave?.attr?.name ?? 'slave';

		let master = children?.find( c => c.prop?.name === masterName );
		let slave = children?.find( c => c.prop?.name === slaveName );

		let masterText = master?.displayValue ?? '';
		let slaveText = slave?.displayValue ?? '';

		if( core.isFilled( masterText ) && core.isFilled( slaveText ) ){

			return `${masterText}${this.prop.displaySeparator}${slaveText}`;

		}

		return masterText || slaveText || '';

	}

	async clear(){

		this.#activeCaseKey = '';
		await super.clear();

	}


	async switchOpts( newOpts, withDependencies, applyCallbacks = [] ){

		if( withDependencies ){

			let cases = this.prop.slave?.cases ?? {};
			let caseItems = {};

			for( let key of Object.keys( cases ) ){

				caseItems[ key ] = this.buildSlaveProp( key );

			}

			await controlCore.withHeadlessControls(

				caseItems,
				this.opts,
				async controls => {

					await Promise.all(

						controls.map( c => c.switchOpts?.( newOpts, true, [] ) )

					);

				},
				{ parentControl: this }

			);

		}

		await super.switchOpts( newOpts, withDependencies, applyCallbacks );

	}



}

bobber.controls.register( 'bobber.dependentControl', DependentControl );


//console.log( '[ DependentControl:: Инициализация модуля ]' );

export { DependentControl };

/* Описание, Примеры, Examples

	=============================================================================
	ОБЩАЯ СПЕЦИФИКАЦИЯ КОНТРОЛА ( bobber.dependentControl )
	=============================================================================
	Составной транзакционный контрол «ведущий — ведомый» ( на базе bobber.compositeControl ).
	Позволяет выбирать тип/режим в ведущем контроле (master), динамически подменяя
	тип, справочник и настройки ведомого контрола (slave) по словарю `slave.cases`.

	ОСОБЕННОСТИ:
	- В режиме покоя склеивает отображаемые значения через `displaySeparator` (по умолчанию `': '`):
	  например «День недели: Среда» или «Точная дата: 22.11.2026».
	- Определяет активный кейс по полю `caseKeyField` (по умолчанию `'name'`) из `master.valueRef`
	  с фолбэком на `String( master.value )`.
	- При смене значения `master` автоматически сбрасывает `slave` (включая `pathRef`),
	  пересоздаёт его под новый кейс внутри транзакционного изолятора и переводит фокус
	  в новый `slave` (если он редактируемый).
	- В `warmup()` прогревает все кейсы из `slave.cases` на изолированном пустом `opts`,
	  чтобы при переключении веток не возникало задержек и скелетонов.
	- Если у выбранного кейса `slave` имеет `readOnly: true` или кейс не требует уточнения,
	  выбор `master` сразу завершает ввод и фиксирует транзакцию.


	=============================================================================
	ВАРИАНТ 1: С общим базовым путём pathData ( День недели / День месяца / Точная дата )
	=============================================================================
	scheduleRule: {
		name: 'scheduleRule',
		type: 'bobber.dependentControl',
		title: 'Расписание',
		layout: 'stacked',
		childrenLayout: 'adaptive',				-> Раскладка master и slave: inline, stacked, adaptive. default - 'adaptive'
		pathData: 'data.schedule',				-> Базовый путь: допишется к относительным путям master и slave
		displaySeparator: ': ',
		caseKeyField: 'name',					-> Поле из объекта справочника master для выбора кейса. default - 'name'
		requireSlave: true,						-> Требовать заполнения slave, если выбран master и slave редактируемый. default - true
		buttons: { clear: true },

		master: {
			name: 'recurrence',
			type: 'bobber.refInput',
			placeholder: 'Периодичность',
			pathData: 'recurrence',				-> Итоговый путь: 'data.schedule.recurrence'
			pathEntityList: 'enums.recurrence'
		},

		slave: {
			attr: {
				name: 'recurrenceDay',
				pathData: 'recurrenceDay',		-> Итоговый путь: 'data.schedule.recurrenceDay'
				placeholder: 'Значение'
			},
			cases: {
				week: {
					type: 'bobber.refInput',
					placeholder: 'День недели',
					pathEntityList: 'enums.week'
				},
				month: {
					type: 'bobber.refInput',
					placeholder: 'День месяца',
					pathEntityList: 'enums.month'
				},
				just: {
					type: 'bobber.dateInput',
					format: 'date',
					placeholder: 'Точная дата',
					pickerContainer: 'tooltip'
				}
			}
		}
	},


	=============================================================================
	ВАРИАНТ 2: С прямыми путями ( Группа пользователей из списка / Пользователь текстом )
	=============================================================================
	assigneeRule: {
		name: 'assigneeRule',
		type: 'bobber.dependentControl',
		title: 'Исполнитель',
		layout: 'stacked',

		master: {
			name: 'assigneeType',
			type: 'bobber.refInput',
			placeholder: 'Тип исполнителя',
			pathData: 'data.assigneeType',
			pathEntityList: 'enums.assigneeTypes'
		},

		slave: {
			attr: {
				name: 'assigneeValue',
				pathData: 'data.assigneeValue',
				placeholder: 'Исполнитель'
			},
			cases: {
				group: {
					type: 'bobber.refInput',
					placeholder: 'Выберите группу',
					pathEntityList: 'enums.userGroups'
				},
				user: {
					type: 'bobber.input',
					controlType: 'text',
					placeholder: 'Введите ФИО или логин'
				}
			},
			default: {
				type: 'bobber.input',
				readOnly: true,
				placeholder: 'Сначала выберите тип'
			}
		}
	}

*/