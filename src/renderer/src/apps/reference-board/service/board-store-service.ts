import { environment } from '@renderer/shared/environments/environment';
import boardStoreServiceElectron from './board-store-service.electron';
import boardStoreServiceWeb from './board-store-service.web';

const boardStoreService = environment.webVersion ? boardStoreServiceWeb : boardStoreServiceElectron;

export default boardStoreService;
