
// import { Dialog } from '/lib/bobber/control/dialog/index.js';


import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';

import { Page } from '/lib/bobber/control/page/index.js';

import { sanitizerHtml } from '/lib/bobber/utils/sanitizerHtml.js';


import pointerHelper from '/lib/bobber/utils/pointerHelper/index.js';

import { uiLocalStateManager } from '/lib/bobber/service/uiLocalStateManager.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];


class DialogWidthLayout {

	width = null;

	constructor( hub ){

		this.hub = hub;

		this.width = this.load();

	}

	load(){

		let saved = uiLocalStateManager.get( this.hub, 'dialogWidth', null );

		return Number.isFinite( saved ) && saved >= 300 ? saved : null;

	}

	save(){

		uiLocalStateManager.setFilled( this.hub, 'dialogWidth', this.width );

	}

	reset(){

		this.width = null;

		this.apply();

		this.save();

	}

	apply(){

		let { container } = this.hub;

		if( !container ) return;

		if( Number.isFinite( this.width ) && this.width >= 300 ){

			container.style.setProperty( '--dialog-width', `${Math.round( this.width )}px` );

		} else {

			container.style.removeProperty( '--dialog-width' );

		}

	}

	startResize( e, resizer ){

		let { container } = this.hub;
		if( !container ) return;

		let startWidth = container.getBoundingClientRect().width;

		let minWidth = 300;
		let maxWidth = Math.max( minWidth, document.documentElement.clientWidth - 32 );

		pointerHelper.startResize( e, resizer, {

			onMove: ({ deltaX }) => {

				let signedDelta = deltaX;
				let nextWidth = startWidth + signedDelta * 2;
				nextWidth = Math.max( minWidth, Math.min( maxWidth, nextWidth ) );

				this.width = Math.round( nextWidth );

				this.apply();

			},

			onEnd: () => this.save()

		});

	}

}




let scopeNameClass = 'Dialog';

class Dialog extends BaseControl {

	nodes = {
		header: null,
		main: null,
		footer: null,
		resizer: null
	};

	constructor( prop, events, parent ){

		super( prop, {}, parent );

		this.id = prop.id;

		this.prop.type ??= 'dialog';

		prop.root ??= document.querySelector( 'body' );

		////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
		// Выводить или нет header. Если выводить то в свойство записывается объект конфигурации, в противном случае false
		prop.header ??= prop.title ? {} : false;

		if( prop.header ){ 

			prop.header.title ??= prop.title ?? false;

			prop.header.hasCancelButton ??= true; // Выводить или нет cancelButton в шапке диалога ( крестик напротив заголовка ). Варианты: true ( выводить ), false ( не выводить );

		}

		////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
		// Выводить или нет footer. Если выводить то в свойство записывается объект конфигурации, в противном случае false 

		let hasFooterConfig = Boolean( prop.footer || prop.standardCommands || prop.confirmButtons || prop.cancelButton );

		prop.footer ??= hasFooterConfig ? {} : false;

		if( prop.footer ){

			let { footer } = prop;

			footer.standardCommands ??= prop.standardCommands;
			footer.confirmButtons   ??= prop.confirmButtons;
			footer.cancelButton     ??= prop.cancelButton;

			footer.hasConfirmButtons ??= Boolean(
				( footer.confirmButtons !== undefined && footer.confirmButtons !== false ) ||
				( footer.standardCommands && footer.confirmButtons !== false )
			);

			footer.hasCancelButton ??= Boolean(
				( footer.cancelButton !== undefined && footer.cancelButton !== false ) ||
				( footer.standardCommands && footer.cancelButton !== false )
			);

			if( footer.hasConfirmButtons ){

				footer.confirmButtons = footer.confirmButtons || 'OK';

			}

			if( footer.hasCancelButton ){

				footer.cancelButton = footer.cancelButton || 'Закрыть';

			}

		}


		prop.isSingleton ??= true; // Не позволяет открывать больше одного диалога с переданным id; Ранее открытый диалог закроется автоматически при открытии нового

		prop.backdropLocked ??= false; // Блокировать закрытие по клику на backdrop


		prop.resizable ??= true; // Разрешить изменять ширину диалога

		if( prop.resizable && prop.id ){

			this.widthLayout = new DialogWidthLayout( this );

		}


		events ??= {};

		events.open     ??= undefined;
		events.confirm  ??= undefined;
		events.close    ??= undefined;

		this.events = events;

		this.#create();

	}


	buildContainerNode(){

		let { prop } = this;

		let container = this.container = document.createElement( 'dialog' );

		this.eventControl = bobber.abortController.registerNode( container );

		container.setAttribute( "closedby", "none" ); // Чтобы не закрывал по Esc

		container.setAttribute( 'id', prop.id );

		return container;

	}

	buildHeaderNode(){

		//console.log( '[ Dialog::buildHeaderNode]' );

		if( !this.prop.header ) return;

		let { header } = this.prop;

		let { title } = header;

		let headerNode = this.nodes.header = document.createElement( 'header' );


		if( title ){

			headerNode.insertAdjacentHTML( 'beforeend', `<span>${ title }</span>`);

		}


		let buttonProps = ( header.buttons ?? [] ).map( btn => {

			let item = controlCore.normalizeButtonProp( btn );

			item.layout ??= 'icon';

			return item;

		});

		if( header.hasCancelButton ){

			let item = controlCore.normalizeButtonProp( "✕" );

			item.layout ??= 'icon';
			item.isDialogCancel = true;

			buttonProps.push( item );

		}

		this.displayButtonProps( buttonProps, headerNode );

		return headerNode;

	}

	buildMainNode(){

		let main = this.nodes.main = document.createElement( 'main' );

		return main;

	}

	buildFooterNode(){

		if( !this.prop.footer ) return;

		let { footer } = this.prop;

		let { cancelButton, confirmButtons } = footer;


		let footerNode = this.nodes.footer  = document.createElement( 'footer' );


		let buttonProps = footer.buttons ?? [];


		if( cancelButton ){

			let item = controlCore.normalizeButtonProp( cancelButton );

			item.isDialogCancel = true;

			buttonProps.push( item );

		}

		if( confirmButtons ){

			let buttons = core.isArray( confirmButtons ) ? confirmButtons : [ confirmButtons ]; // Тут может быть строка, prop контрола Button или массив этих значений

			buttons.forEach( ( button, i ) => {

				let item = controlCore.normalizeButtonProp( button );

				item.isDialogConfirm = true;

				buttonProps.push( item );

			});

		}

		this.displayButtonProps( buttonProps, footerNode );


		return footerNode;

	}

	buildResizerNodes(){

		if( !this.widthLayout ) return;

		let resizer = this.nodes.resizer = pointerHelper.createResizer({ side: 'right' });

		return resizer;

	}



	#create()
	{

		let { prop } = this;

		let { id, isSingleton, root } = prop;


		if( isSingleton ) Dialog.destroyById( id );


		let container = this.buildContainerNode();


		let header = this.buildHeaderNode();
		if( header ) container.append( header );

		let main = this.buildMainNode();
		if( main ) container.append( main );

		let footer = this.buildFooterNode();
		if( footer ) container.append( footer );


		let resizer = this.buildResizerNodes();
		if( resizer ){

			container.append( resizer );

			this.widthLayout.apply();

		}


		root.append( container );


		this.#subscribeEvents();

		bobber.nodeContexter.set( container, this );

	}

	#subscribeEvents()
	{

		let { container, eventControl: { signal }, events, nodes: { resizer } , prop } = this;

		container.addEventListener( 'click', e => {

			/////////////////////////////////////////////////////////////
			// Нажат backdrop

			if( e.target === container ){

				if( !prop.backdropLocked ){

					this.close( 'backdrop' );

				}

				return;

			}

			/////////////////////////////////////////////////////////////
			// Обработка нажатия кнопок

			let button = e.target.closest( 'button' );

			let context = bobber.nodeContexter.get( button );

			if( context?.closestControl?.( this ) ){

				if( context?.prop?.isDialogConfirm ){

					let action = context.prop.name ?? context.prop.role;

					this.confirm( action, context, e );

				} else 

				if( context?.prop?.isDialogCancel ){

					this.close( 'close' );

				}

			}

		}, { signal } );

		container.addEventListener( 'close', e => {

			this.destroy();

		}, { signal } );

		container.addEventListener( 'cancel', e => {

			//console.log( 'cancelButton' );

			// Пока что в хроме есть баг, тут не отменить закрытие по эскейпт
			// Первый раз событие отменяется а второй раз всё равно срабатывает
			// На данный момент закрытие по Esc реализовано в keydown

		}, { signal } );

		container.addEventListener( 'keydown', e => {

			if( e.key === 'Escape' ) { //Esc

				let inputTags = [ 'INPUT', 'TEXTAREA', 'SELECT' ];

				if ( !inputTags.includes( e.target.tagName ) ) {

					e.stopPropagation();

					this.close( 'pressEscape' );

				}

			}

		}, { signal } );

		let handlers = this.getParentEventHandlers( container );

		if( this.widthLayout ){

			handlers.area( 'resizer', 'pointerdown', ( resizer, ctx ) => {

				let e = ctx.originalEvent;
				if( e.button !== 0 ) return;

				e.preventDefault();
				e.stopPropagation();

				this.widthLayout.startResize( e, resizer );

			}, this, scopeNameClass );

			handlers.area( 'resizer', 'doublepress', ( resizer, ctx ) => {

				ctx.originalEvent.stopPropagation();
				this.widthLayout.reset();

			}, this, scopeNameClass );

		}

	}

	displayHTML( htmlContent ){

		let { main } = this.nodes;

		let htmlNode = document.createElement( 'div' );

		htmlNode.dataset.area = 'content';

		htmlNode.innerHTML = sanitizerHtml( htmlContent );

		main.append( htmlNode );

		return main;

	}

	displayItems( items, dialogOpts, imap, parentNode = null ){

		this.dialogOpts = dialogOpts;

		if( !parentNode ) parentNode = this.nodes.main;

		return super.displayItems( items, dialogOpts, imap, parentNode );

	}

	displayButtonProps( buttonProps, parentNode ){

		if( buttonProps?.length <= 0 ) return;

		let items = {

			group: {
				type: "buttonGroup",
				items: {}
			}

		};

		buttonProps.forEach( ( button, i ) => {

			let key = `btn${i}`;

			let item = controlCore.normalizeButtonProp( button );

			items.group.items[ key ] = item;

		});

		super.displayItems( items, {}, 'group', parentNode );

	}


	open(){

		let { container, events: { open } } = this;

		let standardProcessing = true;

		let e = {

			preventStandard: () => standardProcessing = false, 

			dialog: this

		};

		open?.( e );

		if( standardProcessing ){

			container.showModal();

			Page.layers.add( container );

		}

		return this;

	}

	confirm( action, context, originalEvent ){

		let { events: { confirm } } = this;

		let standardProcessing = true;

		let e = {
			dialog: this,
			action,
			context,
			originalEvent,
			preventStandard: () => standardProcessing = false
		};

		confirm?.( e );

		if( standardProcessing ){

			this.close( 'confirmButton' );

		}

	}

	close( reason = 'programmatic' ){

		let { container, events: { close } } = this;

		let unpreventableReasons = [ 'pressEscape', 'destroyById' ];

		let canPrevent = !unpreventableReasons.includes( reason );

		let standardProcessing = true;

		let e = {

			preventStandard: () => {

				if( canPrevent ) standardProcessing = false;

			},

			reason,

			dialog: this

		};

		close?.( e );

		if( standardProcessing ){

			Page.layers.remove( container );

			container?.close?.();

			return true;

		}

		return false;

	}


	destroy(){

		let { nodes, container } = this;

		if( !container ) return; // Защита от повторного вызова

		Page.layers.remove( container );

		container.remove();
		this.container = null;

		nodes.header = null;
		nodes.main = null;
		nodes.footer = null;
		nodes.resizer = null;

		this.eventControl?.abort?.();
		this.eventControl = null;

		this.disconnect();

	}

	// ==========================================
	// СТАТИЧЕСКИЕ МЕТОДЫ

	static show( prop, events, parent ) {

		return new Dialog( prop, events, parent ).open();

	}

	static destroyById( id ){

		let containers = document.querySelectorAll( `#${id}` );

		containers.forEach( node => {

			bobber.nodeContexter.get( node )?.close( 'destroyById' );

		});

	}

	// ==========================================
	// СТАТИЧЕСКИЕ МЕТОДЫ ( СТАНДАРТНЫЕ ДИАЛОГИ )

	static confirm( payload, handler = null ) {

		let config = payload ?? {};

		if( typeof payload === 'string' ){

			config = { text: payload };

		}


		config.confirmButtons ??= config.confirm ?? 'OK';

		config.cancelButton ??= config.cancel ?? 'Отмена';

		config.resizable ??= false;


		let { text = '', icon = '', title = "Подтверждение", confirmButtons, cancelButton, resizable } = config;

		if( icon ){

			icon = controlCore.getIconNode( icon ).outerHTML;

		}

		let html = `${icon}<div data-area="message"><p>${text}</p></div>`

		//-----------------------------------------------------

		let dialogProp = {
			id: 'dialogConfirm',
			title,
			confirmButtons,
			cancelButton,
			resizable
		};

		let open = ( e ) => {

			e.dialog.displayHTML( html );

		};

		let confirm = ( e ) => {

			handler?.( e );

		};

		return Dialog.show( dialogProp, { open, confirm } );

	}



	static questionConfirm( text, handler, config ){

		return Dialog.confirm( { ...config, text, icon: "bi-question-circle" }, handler );

	}

	static warningConfirm( text, handler, config = {} ){

		config ??= {};

		config.title ??= 'Внимание';

		return Dialog.confirm( { ...config, text, icon: "bi-exclamation-triangle" }, handler );

	}

	static errorConfirm( text, handler, config ){

		config ??= {}

		config.title ??= 'Ошибка';

		config.confirmButtons ??= Boolean( handler );

		config.cancelButton ??= 'Закрыть';


		return Dialog.confirm( {  ...config, text, icon: "bi-x-circle" }, handler );

	}

	static successConfirm( text, handler, config ){

		config ??= {}

		config.title ??= 'Выполнено';

		config.confirmButtons ??= Boolean( handler );

		config.cancelButton ??= 'Закрыть';

		return Dialog.confirm( { ...config, text, icon: "bi-check-circle" }, handler );

	}

	static infoConfirm( text, handler, config ){

		config ??= {}

		config.title ??= 'Информация';

		config.confirmButtons ??= Boolean( handler );

		config.cancelButton ??= 'Закрыть';

		return Dialog.confirm( { ...config, text, icon: "bi-info-circle" }, handler );

	}


	static prompt( payload, type, handler, context = {} ) {

		let config = payload ?? {};

		if( typeof payload === 'string' ){

			config = { text: payload };

		}

		config.confirmButtons ??= config.confirm ?? 'OK';

		config.cancelButton ??= config.cancel ?? 'Отмена';


		let { text = '', title = 'Ввод данных', confirmButtons, cancelButton, backdropLocked = true } = config;

		////////////////////////////////////////////////////////////

		let valueItemKey = '#dialogPromptValue';

		let imap = { fieldset: [ valueItemKey ] };

		let controlProp = {
			name: "value",
			type: "input",
			layout: 'stacked',
			pathData: "value",
			buttons: { clear: true }
		};

		let items = { [ valueItemKey ]: controlProp };

		let typesMap = {
			'string':   {},
			'number':   { controlType: "number" },
			'date-day':     { type: "dateinput", content: "day", btn: { choice: true } },
			'textarea': { type: "bobber.textarea" }
		};

		let typeConfig = typeof type === 'object' ? type : typesMap[type];

		if( typeConfig ){

			Object.assign( controlProp, typeConfig );

		}

		////////////////////////////////////////////////////////////

		let dialogProp = {
			id: 'dialogPrompt',
			title,
			confirmButtons,
			cancelButton,
			backdropLocked
		};

		let open = ( e ) => {

			let { dialog } = e;

			let section = controlCore.buildControlArea( 'value-prompt', 'section' );

			if( text ){

				section.insertAdjacentHTML( 'beforeend', `<p>${text}</p>` );

			}

			dialog.displayItems( items, context, imap, section );

			dialog.nodes.main.append( section );


			dialog.promptControl = () => {

				return dialog.controlsList.find( s => s.prop === controlProp );

			};

			dialog.promptSelectedValue = () => {

				let control = dialog.promptControl();

				if( 'get_data' in control ){ // Для совместимости с fjs

					return control.get_data();

				} else { // bobber.js

					return control?.dataValue;

				}

			};

			dialog.promptControlFocus = ( control ) => {

				if( control?.wait?.controlReady ){

					control.wait.controlReady?.callWhenReady( s => s?.focus?.() ) ;

				} else {

					core.queueMacrotask( () => control?.focus?.(), 50 );

				}

			};

			let control = dialog.promptControl();

			let handlers = dialog.getParentEventHandlers( section );

			handlers.control( controlProp.name, 'data-changed', ( container, ctx ) => {

				if( ctx.originalEvent.detail.control !== control ) return;

				let { reason } = ctx.originalEvent.detail ?? {};

				if( reason !== 'pressEnter' ) return;

				dialog.confirm( reason, control, ctx.originalEvent );

			}, dialog, `${scopeNameClass}:prompt` );

			// -+ 2026-11-19
			dialog.promptControlFocus( control );
			//core.queueMacrotask( () => control?.focus?.(), 50 );
			// --2026-11-19

		};

		let confirm = ( e ) => {

			let { dialog } = e;

			let control = dialog.promptControl();

			e.detail ??= {};

			e.detail.prompt = { control };
			
			handler?.( dialog.promptSelectedValue(), e );

		};

		return Dialog.show( dialogProp, { open, confirm } );

	}

}


//console.log( '[ Dialog:: Инициализация модуля ]' );

bobber.controls.register( 'bobber.dialog', Dialog );


export { Dialog };


/* Описание, Примеры, Examples

	=============================================================================
	5. Стандартные диалоги подтверждения: Dialog.confirm / Dialog.warningConfirm
	=============================================================================

	// При вызове откроется форма с заголовком "Подтверждение", переданым текстом ( + опционально иконкой )
	в основной области и двумя кнопками "Отмена", "OK" в футере.

	///////////////////////////////////////////////////////////////////////////////
	// Вариант 5.1: Простой вызов. Dialog.confirm( string, handler );
	// Выводится только сообщение

	Dialog.confirm( "Удалить запись?", ( e ) => {

		// Действия выполняемые после подтверждения

	});

	///////////////////////////////////////////////////////////////////////////////
	// Вариант 5.2: Вывод иконки и замена стандартных кнопок ( preventStandard )

	let confirmConfig = {

		text: "Видите иконку qr-code рядом с надписью?",

		icon: "bi-qr-code",

		confirmButtons: "Да",

		cancelButton: "Нет"

	};

	Dialog.confirm( confirmConfig, ( e ) => {

		// Действия выполняемые после подтверждения

	});

	///////////////////////////////////////////////////////////////////////////////
	// Вариант 5.3: Асинхронное подтверждение ( preventStandard )
	
	Dialog.confirm( "Вы уверены? Действие необратимо.", async ( e ) => {

		e.preventStandard(); // Отменяем автоматическое закрытие диалога

		await api.deleteItem();

		e.dialog.close(); // Закрываем вручную после ответа сервера

	});

	///////////////////////////////////////////////////////////////////////////////
	// Вариант 5.4: Стандартные диалоги с подтверждением и уведомления
	// В зависимости от выбранной формы добавиться свой иконка и заголовок
	// Сигнатура: Dialog.<method>( text, handler, config )
	// В config можно переопределить: title (строка), confirm (строка | false), cancel (строка | false)

	// 1. Диалоги с подтверждением (кнопки по умолчанию: "OK" и "Отмена")
	Dialog.questionConfirm( text, handler, config ) // title: "Подтверждение", icon: "bi-question-circle"
	Dialog.warningConfirm( text, handler, config )  // title: "Внимание",      icon: "bi-exclamation-triangle"

	// 2. Диалоги-уведомления ( по умолчанию только кнопка "Закрыть"; если передать handler — появится кнопка "OK" )
	Dialog.errorConfirm( text, null, config )       // title: "Ошибка",        icon: "bi-x-circle"
	Dialog.successConfirm( text, null, config )     // title: "Выполнено",     icon: "bi-check-circle"
	Dialog.infoConfirm( text, null, config )        // title: "Информация",    icon: "bi-info-circle"

	// Пример переопределения заголовка и кнопки подтверждения:
	Dialog.warningConfirm( "Данные будут безвозвратно удалены", () => {
		
		// Действие при нажатии на "Удалить"
		
	}, { title: "Удаление", confirm: "Удалить" } );

	=============================================================================
	10. Стандартный диалог ввода: Dialog.prompt( payload, type, handler, context )
	=============================================================================

	// Первый параметр ( payload ) принимает либо строку ( text ), либо объект конфигурации:
	// { text?: string, title?: string, confirm?: string, cancel?: string }
	// По умолчанию: title = 'Ввод данных', confirm = 'ОК', cancel = 'Отмена'

	// Пример с кастомным заголовком и кнопкой:

	let promptPayload = {
		title: "Переименование",
		text: "Введите новое имя файла",
		confirm: "Сохранить"
	};

	let context = { value: "document.pdf" };

	Dialog.prompt( promptPayload, 'string', () => {

		// Выполняем переименование после ввода

	}, context);

	=============================================================================
	Вариант 10.1: Базовые строковые типы ('string' | 'number' | 'date-day' | 'textarea')
	=============================================================================

	let text = "Ввод значения, строка";		// -> Если указан, то будет выведен над контролом. default: "";

	let appData = { stringValue: "Начальное значние" };	// -> Текущее значение

	let dialogData = { value: appData.stringValue };    // -> Начальное значение передаётся в поле value. Необязательный параметр

	Dialog.prompt( text, 'string', ( value = '', e ) => {

		// value -> Введённое и нормализованное значение
		// e.detail.prompt.control -> Инстанс контрола ввода

		value = value.trim();

		if( value !== appData.stringValue ){

			appData.stringValue = value;

		}

	}, dialogData );

	// Примечание: handler срабатывает по кнопке подтверждения (или Enter), даже если пользователь не менял значение.
	// При обработке значения в handler рекомендуется проверять: value !== appData.stringValue.

	=============================================================================
	Вариант 10.2: Передача кастомного конфига контрола вторым параметром
	( Поддерживается любой контрол bobber: который отвечает за работу со значениями
	bobber.input, bobber.refInput, bobber.date. C модификаторами списокв и multiple )
	=============================================================================

	///////////////////////////////////////////////////////////////////////////////
	// 10.2.1 Ссылка со списком в opts, выбор одного значения
	
	let controlProp = {
		name: "gender",
		type: "bobber.refInput",
		layout: 'stacked',
		pathData: 'data.gender',
		pathEntityList: 'enums.gender',		// -> shortcut properties стратегии выбора из списка по пути к данным
	};

	let dialogOpts = {

		data: { gender: 'm' },	// -> Начальное значение ( ссылка подтянется в data.genderRef автоматически )

		enums: {				

			gender: [								// -> Список значений в opts
				{ id: 'm', title: 'Мужской' },
				{ id: 'f', title: 'Женский' }
			]

		}

	};

	Dialog.prompt( "Выберите пол", controlProp, ( value, e ) => {

		// value -> будет равен dialogOpts.data.gender
		
		// dialogOpts.data.gender -> 'm' или 'f' или ''
		// dialogOpts.data.genderRef -> { id: 'm', title: 'Мужской' } или { id: 'f', title: 'Женский' } или undefined

	}, dialogOpts );
	
	///////////////////////////////////////////////////////////////////////////////
	// 10.2.2 Ссылка со списком в prop, выбор нескольких значения

	let controlProp = {
		name: "gender",
		type: "bobber.refInput",
		layout: 'stacked',
		multiple: true,						// -> shortcut properties Модификатор списка значений
		pathData: 'gender',
		entityList: [						// -> shortcut properties стратегии выбора из списка из prop
			{ id: 'm', title: 'Мужской' },
			{ id: 'f', title: 'Женский' }
		],
	};

	let dialogData = {}; // Без начального значения

	Dialog.prompt( "Выберите пол", controlProp, ( value, e ) => {

		// value -> Будет равно dialogData.gender

		// dialogData.gender ->
		//	[ 'm' ] или
		//	[ 'f' ] или
		//	[ 'm', 'f' ] или
		//	[]

		// dialogData.genderRef ->
		//	[ { id: 'm', title: 'Мужской' } ] или
		//	[ { id: 'f', title: 'Женский' } ] или
		//	[ { id: 'm', title: 'Мужской' }, { id: 'f', title: 'Женский' } ] или
		//	[]

	}, dialogData );

	=============================================================================
	20. Вывод произвольного HTML в основную область ( main ) через displayHTML
	=============================================================================

	// Метод dialog.displayHTML( htmlString ) принимает HTML-строку,
	// пропускает её через sanitizerHtml и добавляет внутрь тега <main> в обертку <div data-area="content">.
	// Обычно вызывается в событии open или сразу после создания/открытия диалога.

	let dialog = Dialog.show({
		id: 'infoHtmlDialog',
		title: 'Справка по системе',
		cancelButton: 'Закрыть'
	}, {
		open: ( e ) => {

			let html = `
				<h3>Добро пожаловать</h3>
				<p>Это произвольный <b>HTML-контент</b>, отрендеренный в центральной части окна.</p>
			`;

			e.dialog.displayHTML( html );

		}
	});

	=============================================================================
	30. Дополнительные кнопки в шапке диалога ( header.buttons )
	=============================================================================

	// В объект header можно передать массив buttons ( конфиги контрола Button ).
	// Кнопки выведутся слева от стандартного крестика закрытия ( если header.hasCancelButton !== false ).
	// Обработка кликов по этим кнопкам происходит через стандартный механизм событий контролов внутри диалога.

	let dialogProp = {
		id: 'historyDialog',
		header: {
			title: 'История изменений',
			buttons: [
				{
					name: 'export-to-file',
					tooltip: 'Выгрузить историю в файл',
					icon: 'bi-file-earmark-arrow-down'
				},
				{
					name: 'import-from-file',
					tooltip: 'Загрузить историю из файла',
					icon: 'bi-file-earmark-arrow-up'
				}
			]
		},
		cancelButton: 'Закрыть'
	};

	let dialog = Dialog.show( dialogProp, {

		open: ( e ) => {

			// Пример подписки на кастомную кнопку из шапки
			let handlers = e.dialog.getParentEventHandlers( e.dialog.nodes.header );

			handlers.control( 'export-to-file', 'click', () => {
				// Логика экспорта
			});

		}

	});

	=============================================================================
	40. Полноценная форма редактирования с изоляцией стейта ( displayItems + ControlContextIsolator )
	=============================================================================

	// Используется для редактирования объектов напрямую из стейта приложения.
	// 1. dialog.displayItems( items, opts, imap ) — рендерит контролы внутри <main> по карте разметки ( imap ).
	// 2. new ControlContextIsolator( dialog.controlsList, opts ) — подменяет рабочий контекст ( opts )
	//    на изолированную копию ( shOpts ). Пользователь может менять поля, но реальный стейт не затрагивается.
	// 3. isolator.commit() в событии confirm — переносит накопленные изменения из изолятора обратно в реальный стейт.
	//    При закрытии диалога ( отмена / Esc / крестик ) изменения автоматически отбрасываются.

	import { ControlContextIsolator } from '/lib/bobber/control/controlContextIsolator.js';

	// Пример: Редактирование профиля пользователя (на базе bobber.input и bobber.refInput)
	let editUserProfile = ( appState ) => {

		let dialogProp = {
			id: 'dialogUserProfile',
			title: 'Профиль пользователя',
			backdropLocked: true,
			standardCommands: true, // Кнопки 'OK' и 'Закрыть'
			confirmButtons: "Сохранить" // 'OK' -> 'Сохранить'
		};

		let open = ( e ) => {

			let { dialog } = e;

			// Карта расположения контролов ( imap )
			let imap = { fieldset: [ 'name', 'email', 'role', 'device', 'id' ] };

			// Конфигурация контролов
			let items = {

				name: {
					name: 'name',
					type: 'bobber.input',
					title: 'Имя',
					layout: 'adaptive',
					pathData: 'data.user.name',
					placeholder: 'Введите имя'
				},

				email: {
					name: 'email',
					type: 'bobber.input',
					title: 'Email',
					layout: 'adaptive',
					pathData: 'data.user.email',
					placeholder: 'user@example.com'
				},

				role: {
					name: 'role',
					type: 'bobber.refInput',
					title: 'Роль',
					layout: 'adaptive',
					pathData: 'data.user.role',
					entityList: [
						{ id: 'admin', title: 'Администратор' },
						{ id: 'user',  title: 'Пользователь' }
					]
				},

				device: {
					name: 'device',
					type: 'bobber.input',
					title: 'Устройство',
					layout: 'adaptive',
					pathData: 'data.user.device'
				},

				id: {
					name: 'id',
					type: 'bobber.input',
					title: 'ID',
					layout: 'adaptive',
					pathData: 'data.user.id',
					readOnly: true
				}

			};

			// Передаём ссылку на реальный объект из стейта приложения
			let dialogOpts = {
				data: { user: appState.currentUser }
			};

			// 1. Отрисовываем контролы
			dialog.displayItems( items, dialogOpts, imap );

			// 2. Изолируем контекст сразу после отрисовки, передав список созданных контролов
			dialog.contextIsolator = new ControlContextIsolator( dialog.controlsList, dialogOpts );

		};

		let confirm = async ( e ) => {

			let { dialog } = e;

			e.preventStandard(); // Отменяем мгновенное закрытие на время асинхронного сохранения

			// 3. Фиксируем изменения из изолятора в реальный стейт ( appState.currentUser )
			dialog.contextIsolator.commit();

			// Сохраняем обновлённый объект из реального стейта в БД / сервер
			await api.saveUserProfile( appState.currentUser );

			dialog.close();

		};

		Dialog.show( dialogProp, { open, confirm } );

	};

	=============================================================================
	100. Конфигурация футера и стандартных кнопок (confirmButtons, cancelButton)
	   Работает идентично как в корне dialogProp, так и внутри dialogProp.footer
	=============================================================================

	///////////////////////////////////////////////////////////////////////////////
	// 100.1 Стандартный набор ( обе кнопки с дефолтными названиями 'OK' и 'Закрыть' )

	let dialogProp = {
		id: 'myDialog',
		title: 'Заголовок',
		standardCommands: true				// -> shortcut property: выведет кнопки 'OK' и 'Закрыть'
	};

	///////////////////////////////////////////////////////////////////////////////
	// 100.2 Только конкретная кнопка (строка или полный конфиг контрола Button)

	// Вариант А: Только кнопка подтверждения
	let dialogProp = {
		id: 'myDialog',
		title: 'Сохранение',
		confirmButtons: 'Сохранить',		// -> Выведет только кнопку подтверждения (footer.hasCancelButton = false)
	};

	// Вариант Б: Несколько кнопок подтверждения (массив) + своя кнопка закрытия
	let dialogProp = {
		id: 'myDialog',
		title: 'Действие с документом',
		confirmButtons: [					// -> Каждая кнопка по клику вызовет событие confirm( action )
			{ name: 'save', title: 'Сохранить' },
			{ name: 'saveAndClose', title: 'Сохранить и закрыть' }
		],
		cancelButton: 'Отмена',				// -> По клику вызовет событие close( 'close' )
	};

	///////////////////////////////////////////////////////////////////////////////
	// 100.3 Вывод стандартных кнопок с отключением одной из них

	let dialogProp = {
		id: 'myDialog',
		title: 'Обязательное действие',
		standardCommands: true,				// -> Включаем стандартный набор ('OK' и 'Закрыть')
		cancelButton: false,				// -> Убираем кнопку закрытия ( останется только 'OK' )
	};

	///////////////////////////////////////////////////////////////////////////////
	// 100.4 Полный формат через объект footer ( имеет приоритет над корнем )

	let dialogProp = {
		id: 'myDialog',
		header: {
			title: 'Заголовок',
			hasCancelButton: false,			// -> Убрать крестик в шапке
		},
		footer: {
			standardCommands: true,			// -> Все шорткаты работают и внутри footer
			confirmButtons: 'Применить',
			cancelButton: false,
		}
	};

	=============================================================================
	110. Изменение ширины диалога ( resizable )
	=============================================================================
	// По умолчанию resizable: true ( для Dialog.confirm — false ).
	// При наличии prop.id ширина сохраняется в UiLocalStateManager (ключ 'dialogWidth')
	// и применяется как желаемая через CSS-переменную --dialog-width (на экранах < 500px игнорируется).
	// Двойной клик по боковому кружку сбрасывает ширину к исходной.


*/

