
// import { WaitGate } from '/lib/bobber/utils/waitGate.js';


class AsyncGate {

	#count = 0;
	#callbacks = [];
	#onStart = null;
	#onComplete = null;
	#waitingResult = null;

	constructor( { onStart, onComplete, waitingResult } = {} ){

		this.#onStart = onStart;
		this.#onComplete = onComplete;
		this.#waitingResult = waitingResult;

	}

	get isReady(){

		return this.#count === 0;

	}

	incOne(){ // Увеличить ожидание на одну операцию: count + 1

		this.#count++;

		if( this.#count === 1 ){

			this.#onStart?.();

		}

		return this;

	}

	doneOne(){ // Уменьшить ожидание на одну операцию: count - 1

		if( this.#count <= 0 ) return this;

		this.#count--;

		if( this.#count === 0 ){

			let payload = this.#resolveResult();

			// Если результат — промис (например, подмена Skeleton), ждём его перед вызовом колбеков
			if( payload instanceof Promise ){

				payload.then( resolved => {

					this.#onComplete?.( resolved );

					this.#execute( resolved );

				});

			} else {

				this.#onComplete?.( payload );

				this.#execute( payload );

			}

		}

		return this;

	}

	callWhenReady( callback ){ // Отложенное получение результата через колбек

		if( this.isReady ){

			let payload = this.#resolveResult();

			if( payload instanceof Promise ){

				payload.then( callback );

			} else {

				callback( payload );

			}

		} else {

			this.#callbacks.push( callback );

		}

	}

	getWhenReady(){ // Возвращает промис, который резолвится при обнулении счётчика

		if( this.isReady ){

			return Promise.resolve( this.#resolveResult() );

		}

		return new Promise( resolve => this.callWhenReady( resolve ) );

	}

	clear(){ // Очистка при disconnect()

		this.#callbacks = [];

		this.#count = 0;

	}

	#resolveResult()
	{

		return typeof this.#waitingResult === 'function'
			? this.#waitingResult()
			: this.#waitingResult;

	}

	#execute( payload ) // Выполнить накопленные операции ожидания
	{

		if( !this.#callbacks.length ) return;

		let queue = this.#callbacks.splice( 0 );

		queue.forEach( fn => fn( payload ) );

	}

}

class WaitGate {

	addGate( name, config = {} ){

		if( [ 'addGate', 'runTrack', 'getGatesByName', 'clearAll', 'constructor' ].includes( name ) ){

			throw new Error( `[WaitGate] Имя "${name}" зарезервировано` );

		}


		if( !Object.hasOwn( this, name ) ){

			this[ name ] = new AsyncGate( config );

		}

		return this[ name ];

	}

	runTrack( gateNames, promiseOrFn ){ // Запускаем и отслеживаем завершение

		let gates = this.getGatesByName( gateNames );

		// 1. Увеличиваем счётчик у всех целевых гейтов
		gates.forEach( gate => gate.incOne() );

		// 2. Запускаем действие
		let promise = Promise.resolve().then( () => 

			typeof promiseOrFn === 'function' ? promiseOrFn() : promiseOrFn 

		);

		// 3. По завершении уменьшаем счётчик у всех гейтов
		promise.then( () => { // Снимает при успешном выполнении
		//promise.finally( () => { // !!! Таким образом можем завершить в любом случае, но это пока не вводим

			gates.forEach( gate => gate.doneOne() );

		});

		return promise;

	}

	getGatesByName( gateNames ){

		let names = Array.isArray( gateNames ) ? gateNames : [ gateNames ];

		let gates = names
			.map( name => this[ name ] )
			.filter( gate => {
				if( !gate ) console.warn( `[WaitGate] Гейт не зарегистрирован` );
				return Boolean( gate );
			});

		return gates;

	}

	clearAll(){

		for( let value of Object.values( this ) ){

			if( value instanceof AsyncGate ){

				value.clear();

			}

		}

	}

}


//console.log( '[ AsyncGate:: Инициализация модуля ]' );

export { WaitGate };


/* Описание, Примеры, Examples

	=============================================================================
	WaitGate — универсальный реестр асинхронных счётчиков ( гейтов )
	=============================================================================

	Зачем нужен:
	Позволяет координировать несколько независимых асинхронных процессов 
	без гонок состояний. Пока хотя бы одна задача держит гейт открытым 
	(счётчик > 0), гейт считается занятым. Как только все задачи завершились 
	(счётчик вернулся в 0) — срабатывают хуки завершения и выполняются 
	все накопленные колбеки и промисы.

	Где применяется:
	1. Циклы UI-состояний (например, гейт controlBusy ):
	   При старте первой задачи (0 -> 1) включаем лоадер / скелетон, 
	   при завершении последней (N -> 0) — выключаем и обновляем отображение.
	2. Ожидание инициализации и загрузки модулей ( например, гейт controlReady ):
	   Пока контрол собирает DOM и лениво подгружает модификаторы/стратегии, 
	   внешний код складывает вызовы в очередь через getWhenReady() / callWhenReady(). 
	   Как только всё готово — очередь разгребается автоматически.
	3. Любые фоновые пакетные операции (запросы к API, валидация, прогрев кэша).

	Из чего состоит:
	- AsyncGate — счётчик активных операций (0 = свободно, > 0 = занято).
	- WaitGate  — контейнер, хранящий именованные гейты.


	// Базовый принцип:
	//   wait.runTrack( 'имяГейта', fn ) — Я блокирую гейт (пока моя функция fn выполняется, контрол считается не готовым ).
	//   await wait.имяГейта.callWhenReady( fn ) / .getWhenReady().then( fn ) — Я жду гейт ( моя функция fn выполнится после того, как все блокирующие операции завершатся ).



	=============================================================================
	1. Создание и настройка гейтов: wait.addGate( name, config )
	=============================================================================

	let wait = new WaitGate();

	// Вариант А: Гейт с реакцией на старт и завершение цикла задач
	wait.addGate( 'controlBusy', {
		onStart: () => this.toggleSkeletonState?.( true ),		// Вызовется 1 раз при переходе 0 -> 1
		onComplete: () => {										// Вызовется 1 раз при возврате N -> 0
			this.toggleSkeletonState?.( false );
			this.syncDisplayValue?.();
		}
	});

	// Вариант Б: Гейт готовности с возвращаемым значением
	wait.addGate( 'controlReady', {
		waitingResult: () => this	// Это значение получат все подписчики getWhenReady / callWhenReady
	});


	=============================================================================
	2. Автоматический трекинг задачи: wait.runTrack( gateNames, fn )
	=============================================================================

	Увеличивает счётчик у переданных гейтов ( incOne ), выполняет fn один раз 
	и уменьшает счётчик ( doneOne ) ТОЛЬКО при успешном завершении ( resolve ).

	Если внутри fn произошла ошибка или вернулся вечный промис new Promise(() => {}) — 
	счётчик не обнулится. Гейт останется заблокированным ( например, скелетон 
	продолжит мерцать, сигнализируя о сбое загрузки модуля контрола ).

	// Трекинг одного гейта:
	this.wait.runTrack( 'controlBusy', async () => {
		await saveFormData();
	});

	// Трекинг сразу нескольких гейтов одной операцией:
	this.wait.runTrack( [ 'controlBusy', 'controlReady' ], async () => {

		let ModuleClass = await import( './someModule.js' );

		this.module = new ModuleClass();

	});

	=============================================================================
	3. Ручное управление счётчиком: incOne() и doneOne()
	=============================================================================

	Используется в двух случаях:
	- когда хочется управлять колбеками/цепочками промисов напрямую без обёртки runTrack;
	- когда старт процесса и его завершение разнесены по разным методам или классам.

	////////////////////////////////////////////////////////////////////////
	// Пример А: Управление асинхронной операцией напрямую и с помощью runTrack

	// А-1 -> Ручное управление

	this.wait.controlReady.incOne();
	this.wait.controlBusy.incOne();

	bobber.strategies.get( type, config ).then( StrategyClass => {

		// Если стратегия не загрузилась — просто выходим, doneOne() не вызываем.
		// Счётчики останутся > 0, скелетон продолжит крутиться.
		if( !StrategyClass ) return;


		let instance = new StrategyClass( config, this );

		this.strategies[ type ] = instance;

		callback?.( instance );


		this.wait.controlReady.doneOne();
		this.wait.controlBusy.doneOne();

	});

	// А-2 -> Запуск с помощью WaitGate.runTrack

	this.wait.runTrack( [ 'controlBusy', 'controlReady' ], async () => {

		let StrategyClass = await bobber.strategies.get(  type, config  );

		if( !StrategyClass ) return new Promise( () => {} );


		let instance = new StrategyClass( config, this );

		this.strategies[ type ] = instance;

		callback?.( instance );

	});

	////////////////////////////////////////////////////////////////////////
	// Пример Б: Жизненный цикл контрола (constructor -> модификаторы -> getContainer)
	class MyControl extends BaseControl {

		constructor( prop, opts, parent ){
			super( prop, opts, parent );

			// Шаг 1. В конструкторе сразу ставим controlReady на паузу (счётчик = 1).
			// Контрол ещё не отрисован, но внешний код уже может подписываться на его готовность.
			this.wait.controlReady.incOne();
		}

		getContainer(){
			// Шаг 2. Строим DOM-разметку контрола
			let container = this.buildContainerNodes();

			// Шаг 3. Запускаем асинхронную загрузку модификаторов.
			// Внутри initModifiers() каждый модификатор делает wait.runTrack(['controlBusy', 'controlReady'], ...)
			// Счётчик controlReady становится = 1 + N (количество модификаторов).
			this.initModifiers();

			// Шаг 4. Разметка готова — снимаем начальную блокировку конструктора (счётчик уменьшается на 1).
			// Если модификаторов не было — счётчик станет 0, и контрол сразу станет готов.
			// Если модификаторы ещё грузятся — счётчик > 0, контрол ждёт их завершения.
			this.wait.controlReady.doneOne();

			return container;

		}

	}

	=============================================================================
	4. Подписка и ожидание завершения: getWhenReady() / callWhenReady()
	=============================================================================

	Если счётчик уже равен 0 — сработает сразу.
	Если счётчик > 0 — колбек или промис встанет в очередь и выполнится в момент обнуления.

	// Через async / await:
	let readyControl = await control.wait.controlReady.getWhenReady();

	readyControl.focus();

	// Через колбек ( без async ):
	control.wait.controlReady.callWhenReady( readyControl => {

		readyControl.focus();

	});

	// Цепочки промисов ( проксирование ):
	// Если waitingResult возвращает другой Promise (как в Skeleton, который ждёт 
	// подмены на реальный контрол), гейт автоматически дождётся и внутреннего промиса.


	=============================================================================
	5. Очистка очередей: wait.clearAll()
	=============================================================================

	Вызывается при уничтожении сущности ( например, в BaseControl.disconnect() ).
	Очищает списки ожидающих колбеков у всех гейтов, чтобы отменённые 
	операции не сработали после удаления DOM-узлов.

 */