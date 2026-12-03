
//import { DeviceUserManager } from '/lib/bobber/service/deviceUserManager.js';

import cryptoHelper from '/lib/bobber/utils/cryptoHelper.js';

import { FileJSON } from '/lib/bobber/utils/opfsHelper/fileJSON.js';

import toaster from '/lib/bobber/control/toaster/index.js';


class DeviceUserManager {

    configFileName = '/device/users/config.json';

    config = null;
    currentUser = null;

    async init(){

		let file = new FileJSON( this.configFileName );

		if( await file.exists() ){

			this.config = await file.read();

		} else {

			this.config = await this.#getDefaultConfig();

			await file.write( this.config );

			console.log( `[UserDevice] Создан дефолтный профиль пользователя.` );

		}

		this.currentUser = this.config.users.find( s => s.id === this.config.currentUser );

    };

    async #getDefaultConfig(){

		let { userAgent } = navigator;

		let browserMarker = 'ПК / Браузер';


		if( userAgent.includes( 'Firefox' ) ){

			browserMarker = 'ПК ( Firefox )';

		} else

		if( userAgent.includes( 'YaBrowser' ) ){

			browserMarker = 'ПК ( Яндекс )';

		} else

		if( userAgent.includes( 'Chrome' ) ){

			browserMarker = 'ПК ( Chrome )';

		} else

		if( userAgent.includes( 'Safari' ) ){

			browserMarker = 'ПК (Safari)';

		}

        if( /Android|iPhone|iPad/i.test( userAgent ) ){

			browserMarker += ' Mobile';

		}


        let userId = cryptoHelper.randomUUID();

        let createdAt = Date.now();

		let defaultUser = {
            id: userId,
            email: 'user@todo.local',
            name: 'Пользователь №1',
            device: browserMarker,
            createdAt: createdAt,
			updatedAt: createdAt
        };

        let config = {
            currentUser: userId,
            users: [ defaultUser ]
        };

		return config;

    }

	async saveUserProfile( profile = {} ){

		let { id } = profile;

		if( !id ) return {};

		profile.updatedAt = Date.now();

		let file = new FileJSON( this.configFileName );

		let config = await file.read();

		let index = config.users.findIndex( s => s.id === id );

		if( index === -1 ){

			config.users.push( profile );

		} else {

			config.users[ index ] = profile;

		}

		//console.log( '[saveUserProfile]', { config } );

		await file.write( config );

		return { success: true };

	}


	getControlUserItems(){

		return {

			email: {
				name : "email",
				title: "Email",
				type: "input",
				title_location: "leftl",
				path_data: "data.user.email"
			},

			name: {
				name : "name",
				title: "Имя",
				type: "input",
				title_location: "leftl",
				path_data: "data.user.name"
			},

			device: {
				name : "device",
				title: "Устройство",
				type: "input",
				title_location: "leftl",
				path_data: "data.user.device"
			},

			id:	{
				name: "id",
				title: "id",
				type: "input",
				title_location: "leftl",
				path_data: "data.user.id",
				readonly: true
			},

			createdAt: {
				name: "createdAt",
				title: "Cоздан",
				type: "dateinput",
				content: "daytime",
				title_location: "leftl",
				path_data: "data.user.createdAt",
				readonly: true,
			},

			updatedAt: {
				name: "updatedAt",
				title: "Обновлён",
				type: "dateinput",
				content: "daytime",
				title_location: "leftl",
				path_data: "data.user.updatedAt",
				readonly: true,
			}

		};

	}

}

export { DeviceUserManager };
