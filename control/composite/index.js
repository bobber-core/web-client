
import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];


let s = window.fjs;

let module = s.modules.control;


class Fcontrol_composite{

	ctr = this;

	prop;

	opts;

	container = null;

	controls = {
		master: null,
		slave: null 
	};

	nodes = {

		control: null,

		master: {

			control: null,

		},

		slave: {

			control: null,

		}

	};

    constructor( property, options ){

		let prop = this.prop = property;

		this.opts = options ?? {};

		prop['title_location'] ??= 'left';

		prop['show_title'] ??= Boolean( prop?.title );

		prop['_control'] = this;


		this.initMaster();

		this.#initEntities();

		{ // Допишем пути к вложенным контролам из основного и проставим ключи у slave,

			/*
				Дописывание путей добавлялось для использования контролов в ячейках таблицы
			*/

			let { master, slave } = prop;

			for( let name of [ 'path_data', 'path_list' ] ){

				resolvePath( master, name );

				resolvePath( slave.attr, name );

				for( let [ key, elem ] of Object.entries( slave.cases ) ){

					Object.defineProperty( elem, '__key', { value: key });

					resolvePath( elem, name );

				};

			}

			function resolvePath( item, name ){

				if( !item?.[name] ) return;

				let value = prop?.[name];

				if( !value ) return;

				item[`_${name}`] ??= item[name];

				item[name] = value + item[`_${name}`];

			}

		}

    }

    get_control(){

        let { ctr, prop, nodes, controls } = this;

        if( nodes.control && nodes.control.length ) return nodes.control;

        let control = ctr.container = $( document.createElement('div') );

		nodes.control = control;

		module.init_input_control_container( control, prop );


		{ // control-title

			if( prop['show_title'] ){

				let $title = $( document.createElement('div') );

				$title.addClass('control-title');

				$title.append(`<label>${prop['title']}:</label>`);

				control.append( $title );

			}

		}


		let controlBody = $( document.createElement('div') );

		controlBody.addClass('control-body');

		control.append( controlBody );


        { // master

			let masterControl = $( document.createElement('div') );

			masterControl.addClass('master');

			controlBody.append( masterControl );

			nodes.master.control = masterControl;

			masterControl.append( controls.master.get_control() );

		}

		{ // slave

			let slaveControl = $( document.createElement('div') );

			slaveControl.addClass('slave');

			controlBody.append( slaveControl );

			nodes.slave.control = slaveControl;

			ctr.renderSlaveControl();

		}

		let $masterInput = $( controls.master.nodes.input );

		$masterInput.on('finish_editing', function( e ){

			e.stopPropagation();

			return false;

        });

		$masterInput.on('f_change', function( e ){

			ctr.renderSlaveControl();

			let slaveProp = controls.slave.prop;

			if( slaveProp?.readonly !== true ){

				queueMicrotask( () => {

					controls.slave.focus();

				});

			}

			return false;

        });


		control.prop('_control', ctr);

		return control;

    }

	set_control( context ){

		// Заглушка, пока используется только для создания

	}

    get_present(){

		let presentation = [];

		let { prop, opts, controls } = this;

		let { master } = controls;

		if( master ){

			let tempMaster = master.fork( { opts } );

			let masterPresent = tempMaster.get_present();

			if( masterPresent ) presentation.push( masterPresent );


			let masterRef = tempMaster.get_ref();

			let caseName = masterRef?.name ?? '';


			let slave = this.getSlaveControlByCaseName( caseName );

			let tempSlave = slave.fork( { opts } );

			let slavePresent = tempSlave.get_present();

			if( slavePresent ) presentation.push( slavePresent );

		}

		return presentation.join(': ');

	}

	get_data(){

		let data = {};

		let { master, slave } = this.controls;

		for( let control of [ master, slave ] ){

			if( control ){

				let name = control?.prop?.name;

				let value = control.get_data();

				data[ name ] = value;

			}

		}

		return data;

	}

	focus(){

		let { master, slave } = this.controls;

		let data = this.get_data();

		let name = master?.prop?.name;

		if( master && data[name] && slave ){

			slave.focus();

		}else{

			master.focus();

		}

	}

	destroy(){

		this.container.remove();

	}

	fork( custom = {} ){ // Изолированная копия

		let shadow = Object.create( this );

		shadow.ctr = shadow;

		Object.assign( shadow, custom );

		return shadow;

	}

	switchOpts( newOpts, withDependencies ){

		let { ctr, controls, prop } = this;

		controls.master.switchOpts( newOpts, withDependencies );

		Object.keys( prop.slave.cases ).forEach( caseName => {

			let control = ctr.getSlaveControlByCaseName( caseName );

			control.switchOpts( newOpts, withDependencies );

		});

	}

	initMaster(){

		let { prop, opts, controls } = this;

		prop.master.name ??= `${prop.name}Master`;

		controls.master = $.fjs_control( prop.master, opts );

	}

    renderSlaveControl(){

		let { nodes, controls } = this;

		nodes.slave.control.empty();

		controls.slave?.set_data?.( '' );

		this.initSlave();

        nodes.slave.control.append( controls.slave.get_control() );

    }

	initSlave(){

        let { prop, controls } = this;

		let { slave } = prop;

		let masterRef = controls.master.get_ref();

		let caseName = masterRef?.name ?? ''; 

		controls.slave = this.getSlaveControlByCaseName( caseName );

	}

	getSlaveControlByCaseName( caseName ){

		let { prop, opts, controls } = this;

		let { slave } = prop;

		let caseProp = slave?.cases?.[ caseName ];

		if( !caseProp ){

			caseProp = {
				type: 'input',
				readonly: true,
				show_title: false,
				__key: 'default'
			};

		}

		if( controls?.slave?.prop?.__key === caseProp.__key ){

			return controls.slave;

		} else {

			let slaveProp = { ... slave.attr,  ... caseProp };

			slaveProp.name ??= `${prop.name}Slave`;

			let control = $.fjs_control( slaveProp, opts );

			return control;

		}

	}


	#initEntities()
	{

		let { prop } = this;

		if( prop?.entities ) return;

		Object.defineProperty( prop, 'entities', {

			value: function() {

				let entities = [];

				let attr = {
					title: prop.title
				};


				let master = { ...attr, ...prop.master };

				entities.push( master );


				let slave = { ...attr, ...prop.slave.attr };

				entities.push( slave );


				return entities;

			},

			enumerable: false, // Метод будет серым в консоли и не попадет в циклы

			writable: false,

			configurable: false

		});

	}

};


s.control['composite'] = Fcontrol_composite; // Добавляем в фабрику

{ // Пример описания в items


	// let items = [

		// recurrenceValue: {

			// name: 'recurrenceValue',
			// type: 'composite',
			// title: "Расписание",
			// title_location: 'top',
			// path_data: "",
			// path_list: "",

			// master:{
				// name: 'recurrence',
				// type: "refinput",
				// path_data: "data.recurrence",
				// path_list: "enums.schedule.recurrence"
			// },

			// slave:{

				// attr:{
					// name: 'value',
					// path_data: "data.value",
				// },

				// cases: {
					// "week":  {
						// type: "refinput",
						// path_list: "enums.schedule.week"
					// },
					// "month": {
						// type: "refinput",
						// path_list: "enums.schedule.month"
					// },
					// "just": {
						// type: "dateinput",
						// content: "day",
						// control_type: "text",
						// btn: { choice: true }
					// }
				// }

			// }

		// }

	// ];

}


export { Fcontrol_composite };