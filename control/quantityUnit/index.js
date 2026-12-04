// import { QuantityUnit } from '/lib/bobber/control/quantityUnit/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import { CompositeControl } from '/lib/bobber/control/atoms/compositeControl/index.js';

"use strict";


let scopeNameClass = 'QuantityUnit';

class QuantityUnit extends CompositeControl {

	constructor( prop, opts, parent ){

		prop.placeholder ??= 'Не указано';
		prop.buttons ??= { clear: true };

		super( prop, opts, parent );

	}

	getChildrenConfig(){

		let { prop } = this;

		let basePath = prop.pathData ?? prop.name;
		let pathAmount = prop.pathAmount ?? `${basePath}.amount`;
		let pathUnit   = prop.pathUnit   ?? `${basePath}.unit`;

		let items = {

			amount: {
				name: 'amount',
				type: 'bobber.input',
				controlType: 'number',
				showLegend: false,
				placeholder: prop.placeholderAmount ?? 'Кол-во',
				buttons: prop.buttonsAmount ?? {},
				pathData: pathAmount
			},

			unit: {
				name: 'unit',
				type: 'bobber.refInput',
				showLegend: false,
				placeholder: prop.placeholderUnit ?? 'Ед. изм.',
				buttons: prop.buttonsUnit ?? { clear: true },
				pathData: pathUnit,
				...( prop.entityList     && { entityList: prop.entityList } ),
				...( prop.pathEntityList && { pathEntityList: prop.pathEntityList } ),
				...( prop.sourceProvider && { sourceProvider: prop.sourceProvider } )
			}

		};

		let imap = [ 'amount', 'unit' ];

		return { items, imap };

	}

	async validateComposite(){

		let amountVal = this.getChild( 'amount' )?.value;
		let unitVal   = this.getChild( 'unit' )?.value;

		let hasAmount = core.isFilled( amountVal );
		let hasUnit   = core.isFilled( unitVal );

		if( hasAmount !== hasUnit ){

			return hasAmount
				? 'Укажите единицу измерения'
				: 'Укажите количество';

		}

		return true;

	}

}

bobber.controls.register( 'bobber.quantityUnit', QuantityUnit );


//console.log( '[ QuantityUnit:: Инициализация модуля ]' );

export { QuantityUnit };