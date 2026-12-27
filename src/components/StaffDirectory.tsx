import {createContext,useContext} from 'react';
import {employees} from '../lib/portal/planning.mjs';
export const StaffDirectoryContext=createContext<{id:string;name:string}[]>(employees);
export const useStaffDirectory=()=>useContext(StaffDirectoryContext);
