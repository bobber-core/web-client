
// import { BaseModifier } from '/lib/bobber/control/atoms/baseModifier/index.js';


class BaseModifier{

	constructor( config, control, sequenceNumber ){

		//console.log( '[ BaseModifier.constructor() ]' );

		this.name = control.prop.name;

		this.config = config;

		this.control = control;

		this.instanceId = control.instanceId;

		this.level = control.level ?? 0;			// Берём уровень контрола

		this.sequenceNumber = sequenceNumber ?? 1;	// Порядковый номер при подключении

	}

	disconnect(){}

}


//console.log( '[ BaseModifier:: Инициализация модуля ]' );

export { BaseModifier };
