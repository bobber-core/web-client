
// import { ControlContextIsolator } from '/lib/bobber/control/controlContextIsolator.js';


class ControlContextIsolator {

	controls = null; // Список контролов

	opts = null; // Исходный контекст

	shOpts = {}; // Копия контекста для редактирования

	constructor( controlsList, opts ){

		this.controls = controlsList;

		this.opts = opts;

		this.isolate();

	}

	isolate(){ // Копируем зависимости контрола и присваиваем ему новый контекст

		this.controls.forEach( async ( control, index ) => {

			// -+2026-11-19
			let controlReady = await control.wait?.controlReady?.getWhenReady?.() ?? control;

			this.controls[ index ] = controlReady; // ++2026-11-19

			controlReady?.switchOpts?.( this.shOpts, true );

			//control?.switchOpts?.( this.shOpts, true );
			// -+2026-11-19

		});

	}

	commit(){ // Сохраняем данные контрола из нового контекста в основной контекст

		this.controls.forEach( control => {

			control?.switchOpts?.( this.opts, false );

		});

	}

}

//console.log( '[ ControlContextIsolator:: Инициализация модуля ]' );

export { ControlContextIsolator };


/* Описание, Примеры, Examples

 	Контрол служить для подмены контекста контролов временным контекстом для внесения изменений
	и применения этих изменени после завершения внесения данных и подтверждения

	* Класс `ControlContextIsolator` (`/lib/bobber/control/controlContextIsolator.js`) подменяет рабочий контекст `opts` группы контролов на изолированный буфер `shOpts` для безопасного редактирования без мутации реального стейта приложения.
	* **Инициализация:** `const isolator = new ControlContextIsolator( controlsList, opts )` — дожидается `controlReady` каждого контрола и вызывает `control.switchOpts( this.shOpts, true )`, копируя текущие значения и зависимости (включая модификаторы) в теневой контекст `shOpts`.
	* **Фиксация (Commit):** `isolator.commit()` вызывает `control.switchOpts( this.opts, false )` для каждого контрола, перенося накопленные изменения из `shOpts` обратно в исходный `opts`.
	* **Откат (Rollback):** при отмене редактирования (закрытие диалога по кнопке «Отмена», `Esc`, клику на `backdrop` или откате `CompositeControl`) `commit()` не вызывается — теневой `shOpts` просто уничтожается вместе с контролами, а исходный `opts` остаётся нетронутым.
	* **Типовой сценарий в `Dialog`:**
	  1. В событии `open` вызывается `dialog.displayItems( items, dialogOpts, imap )`.
	  2. Сразу после отрисовки создаётся `dialog.contextIsolator = new ControlContextIsolator( dialog.controlsList, dialogOpts )`.
	  3. В событии `confirm` вызывается `dialog.contextIsolator.commit()`, после чего обновлённый реальный стейт сохраняется на бэкенд / в БД.

	*/
