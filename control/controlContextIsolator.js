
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

*/
